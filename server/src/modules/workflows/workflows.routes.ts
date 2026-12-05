import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireCsrf } from '../../middleware/csrf';
import { intentRateLimiter } from '../../middleware/rateLimit';
import { requirePermission } from '../../middleware/rbac';
import { validateBody } from '../../middleware/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import { interpretPromptSchema } from '../intent/intent.schema';
import {
  cancelWorkflowController,
  decideApprovalController,
  executeWorkflowController,
  getWorkflowController,
  interpretWorkflowController,
  listApprovalsController,
  listWorkflowsController,
  recoverWorkflowController,
} from './workflows.controller';
import { decideApprovalSchema } from './workflows.schema';

export const workflowsRouter = Router();
workflowsRouter.use(authenticate);

workflowsRouter.get('/', asyncHandler(listWorkflowsController));
workflowsRouter.post(
  '/interpret',
  requireCsrf,
  intentRateLimiter,
  validateBody(interpretPromptSchema),
  asyncHandler(interpretWorkflowController),
);
workflowsRouter.get('/:id', asyncHandler(getWorkflowController));
workflowsRouter.post('/:id/execute', requireCsrf, asyncHandler(executeWorkflowController));
workflowsRouter.post('/:id/cancel', requireCsrf, asyncHandler(cancelWorkflowController));
workflowsRouter.post('/:id/recover', requireCsrf, asyncHandler(recoverWorkflowController));

export const approvalsRouter = Router();
approvalsRouter.use(authenticate);

approvalsRouter.get('/', asyncHandler(listApprovalsController));
approvalsRouter.post(
  '/:id/decide',
  requireCsrf,
  requirePermission('payments:retry:approve'),
  validateBody(decideApprovalSchema),
  asyncHandler(decideApprovalController),
);
