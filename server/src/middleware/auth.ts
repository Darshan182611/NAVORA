import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../config/env';
import { SessionModel } from '../models/Session.model';
import { UserModel, UserRole, UserStatus } from '../models/User.model';
import { recordAuditEvent } from '../modules/audit/audit.service';
import { asyncHandler } from '../utils/asyncHandler';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
      authSessionId?: string;
    }
  }
}

export const authenticate = asyncHandler(
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const token = req.cookies?.[env.AUTH_COOKIE_NAME];

    if (!token || typeof token !== 'string') {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'Authentication required',
        },
      });
      return;
    }

    let payload: string | jwt.JwtPayload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET, {
        algorithms: ['HS256'],
        issuer: 'navora-api',
        audience: 'navora-client',
      });
    } catch (err) {
      const isExpired = err instanceof jwt.TokenExpiredError;
      res.status(401).json({
        success: false,
        error: {
          code: isExpired ? 'TOKEN_EXPIRED' : 'INVALID_TOKEN',
          message: isExpired
            ? 'Session expired. Please sign in again.'
            : 'Invalid authentication token',
        },
      });
      return;
    }

    if (
      !payload ||
      typeof payload !== 'object' ||
      typeof payload.sub !== 'string' ||
      !mongoose.isObjectIdOrHexString(payload.sub) ||
      typeof payload.jti !== 'string' ||
      payload.jti.length === 0
    ) {
      res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_TOKEN',
          message: 'Invalid authentication token',
        },
      });
      return;
    }

    const session = await SessionModel.findOne({
      sessionId: payload.jti,
      userId: payload.sub,
    }).lean();

    if (!session || session.revokedAt !== null || session.expiresAt.getTime() <= Date.now()) {
      res.status(401).json({
        success: false,
        error: {
          code: 'SESSION_REVOKED',
          message: 'Session has been revoked or expired. Please sign in again.',
        },
      });
      return;
    }

    const user = await UserModel.findById(payload.sub).lean();
    if (!user) {
      res.status(401).json({
        success: false,
        error: {
          code: 'UNAUTHENTICATED',
          message: 'User account not found',
        },
      });
      return;
    }

    if (user.status !== 'ACTIVE') {
      await recordAuditEvent({
        userId: user._id,
        action: 'AUTH_SESSION_CHECK',
        permission: 'auth:session',
        decision: 'DENIED',
        result: 'FAILURE',
        metadata: { reason: 'ACCOUNT_DISABLED', path: req.originalUrl },
      });

      res.status(403).json({
        success: false,
        error: {
          code: 'ACCOUNT_DISABLED',
          message: 'Account is disabled',
        },
      });
      return;
    }

    req.authSessionId = payload.jti;
    req.authUser = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
    };

    next();
  },
);
