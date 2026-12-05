import { IWorkflowRun, WorkflowRunModel, WorkflowStatus } from '../models/WorkflowRun.model';

export const ALLOWED_TRANSITIONS: Record<WorkflowStatus, readonly WorkflowStatus[]> = {
  PENDING: ['VALIDATING', 'CANCELLED'],
  VALIDATING: ['RUNNING', 'AWAITING_APPROVAL', 'FAILED'],
  AWAITING_APPROVAL: ['RUNNING', 'FAILED', 'CANCELLED'],
  RUNNING: ['VERIFYING', 'RECOVERING', 'FAILED'],
  RECOVERING: ['RUNNING', 'FAILED'],
  VERIFYING: ['COMPLETED', 'RECOVERING', 'FAILED'],
  COMPLETED: [],
  FAILED: [],
  CANCELLED: [],
} as const;

export const TERMINAL_STATES: ReadonlySet<WorkflowStatus> = new Set([
  'COMPLETED',
  'FAILED',
  'CANCELLED',
]);

export class WorkflowTransitionError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkflowTransitionError';
  }
}

export function isTerminalStatus(status: WorkflowStatus): boolean {
  return TERMINAL_STATES.has(status);
}

export function canTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export async function transitionWorkflowState(
  workflowId: string,
  expectedFrom: WorkflowStatus,
  to: WorkflowStatus,
  extraSet: Record<string, unknown> = {},
): Promise<IWorkflowRun> {
  if (!canTransition(expectedFrom, to)) {
    throw new WorkflowTransitionError(
      409,
      'INVALID_STATE_TRANSITION',
      `Transition from ${expectedFrom} to ${to} is not permitted`,
    );
  }

  const updated = await WorkflowRunModel.findOneAndUpdate(
    { _id: workflowId, status: expectedFrom },
    { $set: { status: to, ...extraSet } },
    { new: true },
  );

  if (!updated) {
    throw new WorkflowTransitionError(
      409,
      'STATE_CONFLICT',
      `Workflow ${workflowId} is no longer in expected state ${expectedFrom}`,
    );
  }

  return updated;
}
