import { Request, Response, Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireCsrf } from '../../middleware/csrf';
import { requirePermission } from '../../middleware/rbac';

/**
 * M3-scoped RBAC verification endpoints.
 * Enforces server-side authentication, CSRF (for POST), and role permissions
 * without implementing M4/M5 business or workflow execution logic.
 */
export const rbacRouter = Router();

rbacRouter.use(authenticate);

rbacRouter.get(
  '/check/products-read',
  requirePermission('products:read'),
  (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: { authorized: true, permission: 'products:read', role: req.authUser!.role },
    });
  },
);

rbacRouter.get(
  '/check/products-compare',
  requirePermission('products:compare'),
  (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: { authorized: true, permission: 'products:compare', role: req.authUser!.role },
    });
  },
);

rbacRouter.get(
  '/check/transactions-read',
  requirePermission('transactions:read'),
  (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: { authorized: true, permission: 'transactions:read', role: req.authUser!.role },
    });
  },
);

rbacRouter.post(
  '/check/retry-request',
  requireCsrf,
  requirePermission('payments:retry:request'),
  (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: { authorized: true, permission: 'payments:retry:request', role: req.authUser!.role },
    });
  },
);

rbacRouter.post(
  '/check/retry-approve',
  requireCsrf,
  requirePermission('payments:retry:approve'),
  (req: Request, res: Response) => {
    res.status(200).json({
      success: true,
      data: { authorized: true, permission: 'payments:retry:approve', role: req.authUser!.role },
    });
  },
);
