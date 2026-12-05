import mongoose from 'mongoose';
import {
  IInterpretedIntent,
  IWorkflowRun,
  IWorkflowStep,
  WorkflowRunModel,
} from '../models/WorkflowRun.model';
import { recordDurableAuditEvent } from '../modules/audit/audit.service';
import { getActionDefinition } from './actionRegistry';
import { isActionConsistentWithWorkflowType } from './actionSchemas';

export class WorkflowPlanError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkflowPlanError';
  }
}

export interface ProposedStepInput {
  action: string;
  parameters: Record<string, unknown>;
}

export interface CreateWorkflowPlanInput {
  userId: string;
  rawPrompt: string;
  interpretedIntent: IInterpretedIntent;
  proposedSteps: ProposedStepInput[];
}

export async function createWorkflowPlan(input: CreateWorkflowPlanInput): Promise<IWorkflowRun> {
  const { userId, rawPrompt, interpretedIntent, proposedSteps } = input;

  if (interpretedIntent.needsClarification || interpretedIntent.workflowType === 'UNSUPPORTED') {
    const workflow = await WorkflowRunModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      rawPrompt,
      interpretedIntent,
      status: 'PENDING',
      steps: [],
      errorCode: null,
      error: null,
    });

    await recordDurableAuditEvent({
      workflowId: workflow._id,
      userId,
      action: 'WORKFLOW_PLAN_CREATED',
      permission: 'workflow:create',
      decision: 'ALLOWED',
      result: 'PENDING',
      metadata: {
        workflowType: interpretedIntent.workflowType,
        needsClarification: interpretedIntent.needsClarification,
      },
    });

    return workflow;
  }

  if (proposedSteps.length === 0) {
    throw new WorkflowPlanError(400, 'EMPTY_WORKFLOW_PLAN', 'Workflow must contain at least one step');
  }

  const actionNames = proposedSteps.map((s) => s.action);
  if (!isActionConsistentWithWorkflowType(interpretedIntent.workflowType, actionNames)) {
    throw new WorkflowPlanError(
      400,
      'WORKFLOW_ACTION_MISMATCH',
      `Actions [${actionNames.join(', ')}] are inconsistent with workflowType ${interpretedIntent.workflowType}`,
    );
  }

  const workflowObjectId = new mongoose.Types.ObjectId();
  const workflowIdStr = String(workflowObjectId);
  const validatedSteps: IWorkflowStep[] = [];

  for (let i = 0; i < proposedSteps.length; i += 1) {
    const proposed = proposedSteps[i];
    const actionDef = getActionDefinition(proposed.action);
    if (!actionDef) {
      throw new WorkflowPlanError(
        400,
        'UNKNOWN_ACTION',
        `Action "${proposed.action}" is not in the allowlisted action registry`,
      );
    }

    const parsedParams = actionDef.inputSchema.safeParse(proposed.parameters);
    if (!parsedParams.success) {
      throw new WorkflowPlanError(
        400,
        'INVALID_ACTION_INPUT',
        `Invalid parameters for action "${proposed.action}": ${parsedParams.error.issues
          .map((iss) => iss.message)
          .join('; ')}`,
      );
    }

    const stepId = `step-${i + 1}`;
    validatedSteps.push({
      stepId,
      action: actionDef.name,
      input: parsedParams.data as Record<string, unknown>,
      output: null,
      status: 'PENDING',
      attempts: 0,
      idempotencyKey: `${workflowIdStr}:${stepId}`,
      executionClaimId: null,
      claimedAt: null,
      leaseExpiresAt: null,
      pendingAuditReconciliation: null,
      verified: false,
      error: null,
      startedAt: null,
      completedAt: null,
    });
  }

  const workflow = await WorkflowRunModel.create({
    _id: workflowObjectId,
    userId: new mongoose.Types.ObjectId(userId),
    rawPrompt,
    interpretedIntent,
    status: 'PENDING',
    steps: validatedSteps,
    errorCode: null,
    error: null,
  });

  await recordDurableAuditEvent({
    workflowId: workflow._id,
    userId,
    action: 'WORKFLOW_PLAN_CREATED',
    permission: 'workflow:create',
    decision: 'ALLOWED',
    result: 'SUCCESS',
    metadata: {
      workflowType: interpretedIntent.workflowType,
      actions: actionNames,
    },
  });

  return workflow;
}
