import mongoose from 'mongoose';
import { ApprovalModel, IApproval } from '../../models/Approval.model';
import { UserRole } from '../../models/User.model';
import { IWorkflowRun, WorkflowRunModel } from '../../models/WorkflowRun.model';
import {
  executeWorkflow,
  resumeOrReconcileWorkflow,
  runWorkflowSteps,
  WorkflowExecutionError,
} from '../../engine/workflowExecutor';
import { transitionWorkflowState } from '../../engine/workflowStateMachine';
import { recordAuditEvent, recordDurableAuditEvent } from '../audit/audit.service';

export class ApprovalError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApprovalError';
  }
}

export async function getWorkflowForUser(
  workflowId: string,
  userId: string,
  role: UserRole,
): Promise<IWorkflowRun> {
  if (!mongoose.isObjectIdOrHexString(workflowId)) {
    throw new WorkflowExecutionError(400, 'INVALID_WORKFLOW_ID', 'Invalid workflow ID');
  }

  const workflow = await WorkflowRunModel.findById(workflowId);
  if (!workflow) {
    throw new WorkflowExecutionError(404, 'WORKFLOW_NOT_FOUND', 'Workflow not found');
  }

  if (role !== 'ADMIN' && String(workflow.userId) !== userId) {
    throw new WorkflowExecutionError(403, 'FORBIDDEN', 'You do not have access to this workflow');
  }

  return workflow;
}

export async function listWorkflowsForUser(userId: string, role: UserRole): Promise<IWorkflowRun[]> {
  const filter = role === 'ADMIN' ? {} : { userId: new mongoose.Types.ObjectId(userId) };
  return WorkflowRunModel.find(filter).sort({ createdAt: -1 }).limit(50);
}

export async function executeWorkflowForUser(
  workflowId: string,
  userId: string,
  role: UserRole,
): Promise<IWorkflowRun> {
  const workflow = await getWorkflowForUser(workflowId, userId, role);
  return executeWorkflow(String(workflow._id), String(workflow.userId));
}

export async function cancelWorkflowForUser(
  workflowId: string,
  actorUserId: string,
  actorRole: UserRole,
): Promise<IWorkflowRun> {
  const workflow = await getWorkflowForUser(workflowId, actorUserId, actorRole);

  if (workflow.status !== 'PENDING' && workflow.status !== 'AWAITING_APPROVAL') {
    throw new WorkflowExecutionError(
      409,
      'CANNOT_CANCEL',
      `Workflow in state ${workflow.status} cannot be cancelled`,
    );
  }

  await recordDurableAuditEvent({
    workflowId: workflow._id,
    userId: actorUserId,
    action: 'WORKFLOW_CANCEL',
    permission: 'workflow:cancel',
    decision: 'ALLOWED',
    result: 'PENDING',
    metadata: { previousStatus: workflow.status },
  });

  if (workflow.status === 'AWAITING_APPROVAL') {
    await ApprovalModel.updateMany(
      { workflowId: workflow._id, decision: 'PENDING' },
      { $set: { decision: 'CANCELLED', decidedAt: new Date(), comment: 'Cancelled by requester' } },
    );
  }

  const cancelled = await transitionWorkflowState(String(workflow._id), workflow.status, 'CANCELLED', {
    errorCode: 'USER_CANCELLED',
    error: 'Workflow cancelled by user',
  });

  await recordAuditEvent({
    workflowId: workflow._id,
    userId: actorUserId,
    action: 'WORKFLOW_CANCEL',
    permission: 'workflow:cancel',
    decision: 'ALLOWED',
    result: 'SUCCESS',
  });

  return cancelled;
}

export async function listApprovalsForUser(userId: string, role: UserRole): Promise<IApproval[]> {
  if (role === 'ADMIN') {
    return ApprovalModel.find().sort({ createdAt: -1 }).limit(50);
  }
  return ApprovalModel.find({ requestedBy: new mongoose.Types.ObjectId(userId) })
    .sort({ createdAt: -1 })
    .limit(50);
}

export async function decideApproval(input: {
  approvalId: string;
  approverId: string;
  decision: 'APPROVED' | 'REJECTED';
  comment?: string;
}): Promise<{ approval: IApproval; workflow: IWorkflowRun }> {
  const { approvalId, approverId, decision, comment } = input;

  if (!mongoose.isObjectIdOrHexString(approvalId)) {
    throw new ApprovalError(400, 'INVALID_APPROVAL_ID', 'Invalid approval ID');
  }

  const existing = await ApprovalModel.findById(approvalId);
  if (!existing) {
    throw new ApprovalError(404, 'APPROVAL_NOT_FOUND', 'Approval request not found');
  }

  if (String(existing.requestedBy) === approverId) {
    await recordDurableAuditEvent({
      workflowId: existing.workflowId,
      userId: approverId,
      action: 'APPROVAL_DECIDE',
      permission: 'payments:retry:approve',
      decision: 'DENIED',
      result: 'FAILURE',
      metadata: { reason: 'SELF_APPROVAL_FORBIDDEN', approvalId },
    });
    throw new ApprovalError(
      403,
      'SELF_APPROVAL_FORBIDDEN',
      'Two-person rule: you cannot approve or reject your own request',
    );
  }

  if (existing.decision !== 'PENDING') {
    throw new ApprovalError(
      409,
      'APPROVAL_ALREADY_DECIDED',
      `Approval is already ${existing.decision} and cannot be changed`,
    );
  }

  // Step 1: Fail-closed durable audit intent BEFORE mutating Approval or WorkflowRun
  const intentEventId = await recordDurableAuditEvent({
    workflowId: existing.workflowId,
    userId: approverId,
    action: 'APPROVAL_DECIDE',
    permission: 'payments:retry:approve',
    decision,
    result: 'PENDING',
    metadata: { phase: 'INTENT', approvalId, comment: comment ?? null },
  });

  // Step 2: Atomic conditional Approval update
  const updatedApproval = await ApprovalModel.findOneAndUpdate(
    {
      _id: approvalId,
      decision: 'PENDING',
      requestedBy: { $ne: new mongoose.Types.ObjectId(approverId) },
    },
    {
      $set: {
        decision,
        approverId: new mongoose.Types.ObjectId(approverId),
        comment: comment ?? null,
        decidedAt: new Date(),
      },
    },
    { new: true },
  );

  if (!updatedApproval) {
    await recordAuditEvent({
      workflowId: existing.workflowId,
      userId: approverId,
      action: 'APPROVAL_DECIDE',
      permission: 'payments:retry:approve',
      decision,
      result: 'FAILURE',
      metadata: { phase: 'OUTCOME', intentEventId, reason: 'CONCURRENT_DECISION' },
    });
    throw new ApprovalError(409, 'APPROVAL_CONFLICT', 'Approval was already decided concurrently');
  }

  const workflowIdStr = String(updatedApproval.workflowId);

  if (decision === 'REJECTED') {
    const rejectedWorkflow = await transitionWorkflowState(
      workflowIdStr,
      'AWAITING_APPROVAL',
      'FAILED',
      {
        errorCode: 'APPROVAL_REJECTED',
        error: comment ? `Approval rejected: ${comment}` : 'Approval rejected by Admin',
      },
    );

    await recordAuditEvent({
      workflowId: updatedApproval.workflowId,
      userId: approverId,
      action: 'APPROVAL_DECIDE',
      permission: 'payments:retry:approve',
      decision: 'REJECTED',
      result: 'SUCCESS',
      metadata: { phase: 'OUTCOME', intentEventId, approvalId },
    });

    return { approval: updatedApproval, workflow: rejectedWorkflow };
  }

  // APPROVED: transition AWAITING_APPROVAL -> RUNNING and execute persisted step
  await transitionWorkflowState(workflowIdStr, 'AWAITING_APPROVAL', 'RUNNING');

  await recordAuditEvent({
    workflowId: updatedApproval.workflowId,
    userId: approverId,
    action: 'APPROVAL_DECIDE',
    permission: 'payments:retry:approve',
    decision: 'APPROVED',
    result: 'SUCCESS',
    metadata: { phase: 'OUTCOME', intentEventId, approvalId },
  });

  const executedWorkflow = await runWorkflowSteps(
    workflowIdStr,
    String(updatedApproval.requestedBy),
  );

  return { approval: updatedApproval, workflow: executedWorkflow };
}

export async function recoverWorkflowForUser(
  workflowId: string,
  actorUserId: string,
  actorRole: UserRole,
): Promise<IWorkflowRun> {
  const workflow = await getWorkflowForUser(workflowId, actorUserId, actorRole);
  return resumeOrReconcileWorkflow(String(workflow._id), actorUserId);
}
