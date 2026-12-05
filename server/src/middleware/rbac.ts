import { NextFunction, Request, RequestHandler, Response } from 'express';
import { hasPermission, Permission } from '../config/permissions';
import { UserRole } from '../models/User.model';
import { recordAuditEvent } from '../modules/audit/audit.service';
import { asyncHandler } from '../utils/asyncHandler';

export function requirePermission(permission: Permission): RequestHandler {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required',
        },
      });
      return;
    }

    if (!hasPermission(user.role, permission)) {
      await recordAuditEvent({
        userId: user.id,
        action: `RBAC_CHECK:${req.method}:${req.originalUrl}`,
        permission,
        decision: 'DENIED',
        result: 'FAILURE',
        metadata: { role: user.role },
      });

      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'You do not have permission to perform this action',
        },
      });
      return;
    }

    await recordAuditEvent({
      userId: user.id,
      action: `RBAC_CHECK:${req.method}:${req.originalUrl}`,
      permission,
      decision: 'ALLOWED',
      result: 'SUCCESS',
      metadata: { role: user.role },
    });

    next();
  });
}

export function requireRole(...roles: UserRole[]): RequestHandler {
  return asyncHandler(async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required',
        },
      });
      return;
    }

    if (!roles.includes(user.role)) {
      await recordAuditEvent({
        userId: user.id,
        action: `ROLE_CHECK:${req.method}:${req.originalUrl}`,
        permission: `role:${roles.join('|')}`,
        decision: 'DENIED',
        result: 'FAILURE',
        metadata: { role: user.role, requiredRoles: roles },
      });

      res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: 'Insufficient role privileges',
        },
      });
      return;
    }

    next();
  });
}
