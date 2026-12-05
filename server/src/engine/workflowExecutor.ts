import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { hasPermission } from '../config/permissions';
import { ApprovalModel } from '../models/Approval.model';
import { AuditLogModel } from '../models/AuditLog.model';
import { TransactionModel } from '../models/Transaction.model';
import { UserModel } from '../models/User.model';
import { IWorkflowRun, IWorkflowStep, WorkflowRunModel } from '../models/WorkflowRun.model';
import { recordDurableAuditEvent } from '../modules/audit/audit.service';
import { ActionExecutionContext, getActionDefinition } from './actionRegistry';
import { isActionConsistentWithWorkflowType } from './actionSchemas';
import { isTerminalStatus, transitionWorkflowState } from './workflowStateMachine';
import { verifyStepResult } from './workflowVerifier';

export const STEP_LEASE_DURATION_MS = 30_000;
const HEARTBEAT_INTERVAL_MS = 10_000;

export class WorkflowExecutionError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkflowExecutionError';
  }
}

async function claimWorkflowStep(
  workflowId: string,
  stepId: string,
  claimId: string,
  leaseDurationMs = STEP_LEASE_DURATION_MS,
): Promise<IWorkflowRun | null> {
  const nowUtc = new Date();
  const leaseExpiresAt = new Date(nowUtc.getTime() + leaseDurationMs);

  return WorkflowRunModel.findOneAndUpdate(
    {
      _id: workflowId,
      status: 'RUNNING',
      steps: {
        $elemMatch: {
          stepId,
          $or: [
            { status: 'PENDING' },
            { status: { $in: ['CLAIMED', 'RUNNING'] }, leaseExpiresAt: { $lte: nowUtc } },
          ],
        },
      },
    },
    {
      $set: {
        'steps.$.status': 'CLAIMED',
        'steps.$.executionClaimId': claimId,
        'steps.$.claimedAt': nowUtc,
        'steps.$.leaseExpiresAt': leaseExpiresAt,
      },
      $inc: { 'steps.$.attempts': 1 },
    },
    { new: true },
  );
}

async function updateFencedStep(
  workflowId: string,
  stepId: string,
  claimId: string,
  expectedStatuses: Array<'CLAIMED' | 'RUNNING'>,
  setFields: Record<string, unknown>,
): Promise<IWorkflowRun | null> {
  return WorkflowRunModel.findOneAndUpdate(
    {
      _id: workflowId,
      steps: {
        $elemMatch: {
          stepId,
          executionClaimId: claimId,
          status: { $in: expectedStatuses },
        },
      },
    },
    { $set: setFields },
    { new: true },
  );
}

async function renewFencedLease(
  workflowId: string,
  stepId: string,
  claimId: string,
  leaseDurationMs = STEP_LEASE_DURATION_MS,
): Promise<boolean> {
  const updated = await updateFencedStep(
    workflowId,
    stepId,
    claimId,
    ['CLAIMED', 'RUNNING'],
    { 'steps.$.leaseExpiresAt': new Date(Date.now() + leaseDurationMs) },
  );
  return Boolean(updated);
}

async function runSingleStepWithFencing(
  workflowId: string,
  step: IWorkflowStep,
  actorUserId: string,
): Promise<{ ok: true } | { ok: false; errorCode: string; error: string }> {
  const actionDef = getActionDefinition(step.action);
  if (!actionDef) {
    return { ok: false, errorCode: 'UNKNOWN_ACTION', error: `Unknown action: ${step.action}` };
  }

  const claimId = crypto.randomUUID();
  const claimedDoc = await claimWorkflowStep(workflowId, step.stepId, claimId);
  if (!claimedDoc) {
    return {
      ok: false,
      errorCode: 'STEP_CLAIM_CONFLICT',
      error: `Step ${step.stepId} is already claimed, completed, or workflow is not RUNNING`,
    };
  }

  let claimLost = false;
  const heartbeat = setInterval(() => {
    void renewFencedLease(workflowId, step.stepId, claimId).then((renewed) => {
      if (!renewed) {
        claimLost = true;
      }
    });
  }, HEARTBEAT_INTERVAL_MS);

  try {
    const startedDoc = await updateFencedStep(workflowId, step.stepId, claimId, ['CLAIMED'], {
      'steps.$.status': 'RUNNING',
      'steps.$.startedAt': new Date(),
    });
    if (!startedDoc || claimLost) {
      return { ok: false, errorCode: 'CLAIM_LOST', error: 'Execution claim lost before start' };
    }

    const operationKey = step.idempotencyKey || `${workflowId}:${step.stepId}`;
    const ctx: ActionExecutionContext = {
      workflowId,
      stepId: step.stepId,
      userId: actorUserId,
      operationKey,
    };

    let output: unknown = null;

    if (actionDef.riskLevel === 'PROTECTED_WRITE') {
      // Reconcile-first: check if the protected operation already committed
      if (actionDef.reconcile) {
        output = await actionDef.reconcile(ctx, step.input);
      }

      if (!output) {
        // Fail-closed: persist durable audit intent BEFORE protected DB mutation
        const intentEventId = await recordDurableAuditEvent({
          workflowId,
          userId: actorUserId,
          action: actionDef.name,
          permission: actionDef.requiredPermission,
          decision: 'ALLOWED',
          result: 'PENDING',
          metadata: { phase: 'INTENT', operationKey, input: step.input },
        });

        if (claimLost) {
          return { ok: false, errorCode: 'CLAIM_LOST', error: 'Execution claim lost before mutation' };
        }

        output = await actionDef.execute(ctx, step.input);

        // Append final durable audit outcome; if this fails, preserve outcome for reconciliation
        try {
          await recordDurableAuditEvent({
            workflowId,
            userId: actorUserId,
            action: actionDef.name,
            permission: actionDef.requiredPermission,
            decision: 'ALLOWED',
            result: 'SUCCESS',
            metadata: { phase: 'OUTCOME', intentEventId, operationKey, output },
          });
        } catch {
          await updateFencedStep(workflowId, step.stepId, claimId, ['RUNNING'], {
            'steps.$.output': output,
            'steps.$.pendingAuditReconciliation': {
              intentEventId,
              operationKey,
              action: actionDef.name,
              permission: actionDef.requiredPermission,
              decision: 'ALLOWED',
              outcome: { output },
            },
          });
          return {
            ok: false,
            errorCode: 'AUDIT_OUTCOME_PENDING',
            error: 'Protected operation committed, but final audit outcome requires reconciliation',
          };
        }
      }
    } else {
      // READ_ONLY action with controlled retry/recovery
      let lastError: unknown;
      const maxAttempts = actionDef.retryPolicy.retryable ? actionDef.retryPolicy.maxAttempts : 1;

      for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
        if (claimLost) {
          return { ok: false, errorCode: 'CLAIM_LOST', error: 'Execution claim lost during read' };
        }
        try {
          output = await actionDef.execute(ctx, step.input);
          lastError = null;
          break;
        } catch (err) {
          lastError = err;
          if (attempt < maxAttempts) {
            await transitionWorkflowState(workflowId, 'RUNNING', 'RECOVERING');
            await transitionWorkflowState(workflowId, 'RECOVERING', 'RUNNING');
          }
        }
      }

      if (lastError) {
        throw lastError;
      }
    }

    if (claimLost) {
      return { ok: false, errorCode: 'CLAIM_LOST', error: 'Execution claim lost before verification' };
    }

    // Transition RUNNING -> VERIFYING
    await transitionWorkflowState(workflowId, 'RUNNING', 'VERIFYING');

    const verification = await verifyStepResult(actionDef, ctx, step.input, output);
    if (!verification.verified) {
      await updateFencedStep(workflowId, step.stepId, claimId, ['RUNNING'], {
        'steps.$.status': 'FAILED',
        'steps.$.output': output,
        'steps.$.verified': false,
        'steps.$.error': verification.reason ?? 'Verification failed',
        'steps.$.completedAt': new Date(),
      });
      return {
        ok: false,
        errorCode: 'VERIFICATION_FAILED',
        error: verification.reason ?? 'Post-execution verification failed',
      };
    }

    const completedStepDoc = await updateFencedStep(workflowId, step.stepId, claimId, ['RUNNING'], {
      'steps.$.status': 'COMPLETED',
      'steps.$.output': output,
      'steps.$.verified': true,
      'steps.$.error': null,
      'steps.$.completedAt': new Date(),
    });

    if (!completedStepDoc) {
      return {
        ok: false,
        errorCode: 'CLAIM_LOST',
        error: 'Stale worker blocked from overwriting step result',
      };
    }

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Step execution failed';
    await updateFencedStep(workflowId, step.stepId, claimId, ['CLAIMED', 'RUNNING'], {
      'steps.$.status': 'FAILED',
      'steps.$.error': message,
      'steps.$.completedAt': new Date(),
    });
    return { ok: false, errorCode: 'EXECUTION_ERROR', error: message };
  } finally {
    clearInterval(heartbeat);
  }
}

export async function runWorkflowSteps(workflowId: string, actorUserId: string): Promise<IWorkflowRun> {
  const workflow = await WorkflowRunModel.findById(workflowId);
  if (!workflow) {
    throw new WorkflowExecutionError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
  }

  for (const step of workflow.steps) {
    if (step.status === 'COMPLETED') {
      continue;
    }

    const res = await runSingleStepWithFencing(workflowId, step, actorUserId);
    if (!res.ok) {
      if (res.errorCode === 'AUDIT_OUTCOME_PENDING') {
        return transitionWorkflowState(workflowId, 'RUNNING', 'VERIFYING', {
          errorCode: 'AUDIT_OUTCOME_PENDING',
          error: res.error,
        });
      }

      const current = await WorkflowRunModel.findById(workflowId).lean();
      if (current && !isTerminalStatus(current.status)) {
        return transitionWorkflowState(workflowId, current.status, 'FAILED', {
          errorCode: res.errorCode,
          error: res.error,
        });
      }
      throw new WorkflowExecutionError(409, res.errorCode, res.error);
    }
  }

  return transitionWorkflowState(workflowId, 'VERIFYING', 'COMPLETED', {
    errorCode: null,
    error: null,
  });
}

export async function executeWorkflow(workflowId: string, actorUserId: string): Promise<IWorkflowRun> {
  const workflow = await WorkflowRunModel.findById(workflowId);
  if (!workflow) {
    throw new WorkflowExecutionError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
  }
  if (isTerminalStatus(workflow.status)) {
    throw new WorkflowExecutionError(
      409,
      'WORKFLOW_TERMINAL',
      `Workflow is already in terminal state ${workflow.status}`,
    );
  }
  if (workflow.status !== 'PENDING') {
    throw new WorkflowExecutionError(
      409,
      'WORKFLOW_NOT_PENDING',
      `Workflow cannot be executed from state ${workflow.status}`,
    );
  }

  if (
    workflow.interpretedIntent.needsClarification ||
    workflow.interpretedIntent.workflowType === 'UNSUPPORTED' ||
    workflow.steps.length === 0
  ) {
    throw new WorkflowExecutionError(
      422,
      'CLARIFICATION_REQUIRED',
      workflow.interpretedIntent.clarificationQuestion ??
        'Workflow requires clarification before execution',
    );
  }

  await transitionWorkflowState(workflowId, 'PENDING', 'VALIDATING');

  const user = await UserModel.findById(actorUserId).lean();
  if (!user || user.status !== 'ACTIVE') {
    return transitionWorkflowState(workflowId, 'VALIDATING', 'FAILED', {
      errorCode: 'USER_INACTIVE',
      error: 'Executing user is inactive or not found',
    });
  }

  const actionNames = workflow.steps.map((s) => s.action);
  if (!isActionConsistentWithWorkflowType(workflow.interpretedIntent.workflowType, actionNames)) {
    return transitionWorkflowState(workflowId, 'VALIDATING', 'FAILED', {
      errorCode: 'WORKFLOW_ACTION_MISMATCH',
      error: 'Workflow actions do not match workflowType',
    });
  }

  let requiresApproval = false;
  let approvalStepId: string | null = null;

  for (const step of workflow.steps) {
    const actionDef = getActionDefinition(step.action);
    if (!actionDef) {
      return transitionWorkflowState(workflowId, 'VALIDATING', 'FAILED', {
        errorCode: 'UNKNOWN_ACTION',
        error: `Action ${step.action} is not allowlisted`,
      });
    }

    const parsed = actionDef.inputSchema.safeParse(step.input);
    if (!parsed.success) {
      return transitionWorkflowState(workflowId, 'VALIDATING', 'FAILED', {
        errorCode: 'INVALID_ACTION_INPUT',
        error: 'Step parameters failed schema validation',
      });
    }

    if (!hasPermission(user.role, actionDef.requiredPermission)) {
      await recordDurableAuditEvent({
        workflowId: workflow._id,
        userId: actorUserId,
        action: actionDef.name,
        permission: actionDef.requiredPermission,
        decision: 'DENIED',
        result: 'FAILURE',
        metadata: { role: user.role },
      });

      return transitionWorkflowState(workflowId, 'VALIDATING', 'FAILED', {
        errorCode: 'PERMISSION_DENIED',
        error: `Role ${user.role} lacks permission ${actionDef.requiredPermission}`,
      });
    }

    if (actionDef.name === 'retry_payment_simulated') {
      const txnId = String((parsed.data as { transactionId: string }).transactionId).toUpperCase();
      const txn = await TransactionModel.findOne({ transactionId: txnId }).lean();
      if (!txn) {
        return transitionWorkflowState(workflowId, 'VALIDATING', 'FAILED', {
          errorCode: 'TRANSACTION_NOT_FOUND',
          error: `Transaction ${txnId} not found`,
        });
      }
      if (txn.status !== 'FAILED') {
        return transitionWorkflowState(workflowId, 'VALIDATING', 'FAILED', {
          errorCode: 'TRANSACTION_INELIGIBLE',
          error: `Transaction ${txnId} has status ${txn.status} and is not eligible for retry`,
        });
      }
    }

    if (actionDef.requiresApproval) {
      requiresApproval = true;
      approvalStepId = step.stepId;
    }
  }

  if (requiresApproval && approvalStepId) {
    await recordDurableAuditEvent({
      workflowId: workflow._id,
      userId: actorUserId,
      action: 'APPROVAL_REQUESTED',
      permission: 'payments:retry:request',
      decision: 'ALLOWED',
      result: 'PENDING',
      metadata: { stepId: approvalStepId },
    });

    await ApprovalModel.create({
      workflowId: workflow._id,
      stepId: approvalStepId,
      requestedBy: new mongoose.Types.ObjectId(actorUserId),
      approverId: null,
      decision: 'PENDING',
    });

    return transitionWorkflowState(workflowId, 'VALIDATING', 'AWAITING_APPROVAL');
  }

  await transitionWorkflowState(workflowId, 'VALIDATING', 'RUNNING');
  return runWorkflowSteps(workflowId, actorUserId);
}

/**
 * Recovers and resumes an interrupted workflow:
 * - Completes pending audit-outcome reconciliation without repeating protected writes.
 * - Resumes AWAITING_APPROVAL only when both Approval=APPROVED and durable audit intent exist.
 * - Reclaims expired CLAIMED/RUNNING step leases and reconciles-first.
 */
export async function resumeOrReconcileWorkflow(
  workflowId: string,
  actorUserId: string,
): Promise<IWorkflowRun> {
  const workflow = await WorkflowRunModel.findById(workflowId);
  if (!workflow) {
    throw new WorkflowExecutionError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
  }
  if (isTerminalStatus(workflow.status)) {
    return workflow;
  }

  // 1. Reconcile any pending audit outcome without re-executing the operation
  const pendingAuditStep = workflow.steps.find((s) => Boolean(s.pendingAuditReconciliation));
  if (pendingAuditStep && pendingAuditStep.pendingAuditReconciliation) {
    const rec = pendingAuditStep.pendingAuditReconciliation;
    await recordDurableAuditEvent({
      workflowId: workflow._id,
      userId: actorUserId,
      action: rec.action,
      permission: rec.permission,
      decision: rec.decision,
      result: 'SUCCESS',
      metadata: {
        phase: 'OUTCOME_RECONCILED',
        intentEventId: rec.intentEventId,
        operationKey: rec.operationKey,
        ...rec.outcome,
      },
    });

    await WorkflowRunModel.updateOne(
      { _id: workflow._id, 'steps.stepId': pendingAuditStep.stepId },
      {
        $set: {
          'steps.$.status': 'COMPLETED',
          'steps.$.verified': true,
          'steps.$.pendingAuditReconciliation': null,
          'steps.$.completedAt': new Date(),
        },
      },
    );

    if (workflow.status === 'VERIFYING') {
      return transitionWorkflowState(workflowId, 'VERIFYING', 'COMPLETED', {
        errorCode: null,
        error: null,
      });
    }
  }

  // 2. Crash after Approval saved (APPROVED) before WorkflowRun -> RUNNING
  if (workflow.status === 'AWAITING_APPROVAL') {
    const approval = await ApprovalModel.findOne({ workflowId: workflow._id }).lean();
    if (!approval || approval.decision !== 'APPROVED' || !approval.approverId) {
      throw new WorkflowExecutionError(
        409,
        'APPROVAL_NOT_GRANTED',
        'Workflow cannot resume without an APPROVED approval record',
      );
    }

    const auditIntent = await AuditLogModel.findOne({
      workflowId: workflow._id,
      action: 'APPROVAL_DECIDE',
      decision: 'APPROVED',
    }).lean();

    if (!auditIntent) {
      throw new WorkflowExecutionError(
        409,
        'MISSING_AUDIT_INTENT',
        'Workflow cannot resume because durable approval audit intent is missing',
      );
    }

    await transitionWorkflowState(workflowId, 'AWAITING_APPROVAL', 'RUNNING');
    return runWorkflowSteps(workflowId, String(workflow.userId));
  }

  // 3. Crash while RUNNING (expired CLAIMED/RUNNING lease)
  if (workflow.status === 'RUNNING') {
    return runWorkflowSteps(workflowId, String(workflow.userId));
  }

  return workflow;
}
