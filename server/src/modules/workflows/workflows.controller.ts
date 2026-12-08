import { Request, Response } from 'express';
import { WorkflowPlanError } from '../../engine/workflowPlanner';
import { WorkflowExecutionError } from '../../engine/workflowExecutor';
import { WorkflowTransitionError } from '../../engine/workflowStateMachine';
import { InterpretPromptInput } from '../intent/intent.schema';
import { interpretUserIntent } from '../intent/intent.service';
import { IntentProviderError } from '../intent/providers/intentProvider.interface';
import { DecideApprovalBody } from './workflows.schema';
import {
  ApprovalError,
  cancelWorkflowForUser,
  decideApproval,
  executeWorkflowForUser,
  getWorkflowForUser,
  listApprovalsForUser,
  listWorkflowsForUser,
  recoverWorkflowForUser,
} from './workflows.service';

function handleWorkflowError(res: Response, error: unknown): boolean {
  if (
    error instanceof WorkflowExecutionError ||
    error instanceof WorkflowTransitionError ||
    error instanceof WorkflowPlanError ||
    error instanceof ApprovalError ||
    error instanceof IntentProviderError
  ) {
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
      },
    });
    return true;
  }
  return false;
}

export async function interpretWorkflowController(req: Request, res: Response): Promise<void> {
  const user = req.authUser!;
  const { prompt } = req.body as InterpretPromptInput;

  try {
    const result = await interpretUserIntent({
      prompt,
      userId: user.id,
      userRole: user.role,
    });
    res.status(result.workflowId ? 201 : 200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    if (handleWorkflowError(res, error)) return;
    throw error;
  }
}

export async function listWorkflowsController(req: Request, res: Response): Promise<void> {
  const user = req.authUser!;
  const workflows = await listWorkflowsForUser(user.id, user.role);
  res.status(200).json({ success: true, data: { workflows } });
}

export async function getWorkflowController(req: Request, res: Response): Promise<void> {
  const user = req.authUser!;
  try {
    const workflow = await getWorkflowForUser(String(req.params.id), user.id, user.role);
    res.status(200).json({ success: true, data: { workflow } });
  } catch (error) {
    if (handleWorkflowError(res, error)) return;
    throw error;
  }
}

export async function executeWorkflowController(req: Request, res: Response): Promise<void> {
  const user = req.authUser!;
  try {
    const workflow = await executeWorkflowForUser(String(req.params.id), user.id, user.role);
    if (workflow.status === 'FAILED') {
      const statusByCode: Record<string, number> = {
        PERMISSION_DENIED: 403,
        TRANSACTION_NOT_FOUND: 404,
        TRANSACTION_INELIGIBLE: 409,
      };
      const statusCode = (workflow.errorCode && statusByCode[workflow.errorCode]) || 409;
      res.status(statusCode).json({
        success: false,
        error: {
          code: workflow.errorCode || 'WORKFLOW_EXECUTION_FAILED',
          message: workflow.error || 'Workflow execution failed',
        },
        data: { workflow },
      });
      return;
    }

    res.status(200).json({ success: true, data: { workflow } });
  } catch (error) {
    if (handleWorkflowError(res, error)) return;
    throw error;
  }
}

export async function cancelWorkflowController(req: Request, res: Response): Promise<void> {
  const user = req.authUser!;
  try {
    const workflow = await cancelWorkflowForUser(String(req.params.id), user.id, user.role);
    res.status(200).json({ success: true, data: { workflow } });
  } catch (error) {
    if (handleWorkflowError(res, error)) return;
    throw error;
  }
}

export async function recoverWorkflowController(req: Request, res: Response): Promise<void> {
  const user = req.authUser!;
  try {
    const workflow = await recoverWorkflowForUser(String(req.params.id), user.id, user.role);
    res.status(200).json({ success: true, data: { workflow } });
  } catch (error) {
    if (handleWorkflowError(res, error)) return;
    throw error;
  }
}

export async function listApprovalsController(req: Request, res: Response): Promise<void> {
  const user = req.authUser!;
  const approvals = await listApprovalsForUser(user.id, user.role);
  res.status(200).json({ success: true, data: { approvals } });
}

export async function decideApprovalController(req: Request, res: Response): Promise<void> {
  const user = req.authUser!;
  const body = req.body as DecideApprovalBody;

  try {
    const result = await decideApproval({
      approvalId: String(req.params.id),
      approverId: user.id,
      decision: body.decision,
      comment: body.comment,
    });
    res.status(200).json({ success: true, data: result });
  } catch (error) {
    if (handleWorkflowError(res, error)) return;
    throw error;
  }
}
