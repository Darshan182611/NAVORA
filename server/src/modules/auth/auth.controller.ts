import { Request, Response } from 'express';
import { env } from '../../config/env';
import { getPermissionsForRole } from '../../config/permissions';
import { SessionModel } from '../../models/Session.model';
import { recordAuditEvent } from '../audit/audit.service';
import { LoginInput } from './auth.schema';
import {
  AuthError,
  generateCsrfToken,
  getAuthCookieOptions,
  getCsrfCookieOptions,
  loginUser,
} from './auth.service';

export function getCsrfController(_req: Request, res: Response): void {
  const csrfToken = generateCsrfToken();
  res.cookie(env.CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions());
  res.status(200).json({
    success: true,
    data: {
      csrfToken,
    },
  });
}

export async function loginController(req: Request, res: Response): Promise<void> {
  const { email, password } = req.body as LoginInput;

  try {
    const { token, user, permissions } = await loginUser(email, password);
    const csrfToken = generateCsrfToken();

    res.cookie(env.AUTH_COOKIE_NAME, token, getAuthCookieOptions());
    res.cookie(env.CSRF_COOKIE_NAME, csrfToken, getCsrfCookieOptions());

    res.status(200).json({
      success: true,
      data: {
        user,
        permissions,
      },
    });
  } catch (error) {
    if (error instanceof AuthError) {
      res.status(error.statusCode).json({
        success: false,
        error: {
          code: error.code,
          message: error.message,
        },
      });
      return;
    }
    throw error;
  }
}

export async function logoutController(req: Request, res: Response): Promise<void> {
  if (req.authSessionId) {
    await SessionModel.updateOne(
      { sessionId: req.authSessionId, revokedAt: null },
      { $set: { revokedAt: new Date() } },
    );
  }

  if (req.authUser) {
    await recordAuditEvent({
      userId: req.authUser.id,
      action: 'AUTH_LOGOUT',
      permission: 'auth:logout',
      decision: 'ALLOWED',
      result: 'SUCCESS',
    });
  }

  const authOpts = getAuthCookieOptions();
  const csrfOpts = getCsrfCookieOptions();

  res.clearCookie(env.AUTH_COOKIE_NAME, {
    httpOnly: authOpts.httpOnly,
    secure: authOpts.secure,
    sameSite: authOpts.sameSite,
    path: authOpts.path,
  });
  res.clearCookie(env.CSRF_COOKIE_NAME, {
    httpOnly: csrfOpts.httpOnly,
    secure: csrfOpts.secure,
    sameSite: csrfOpts.sameSite,
    path: csrfOpts.path,
  });

  res.status(200).json({
    success: true,
    data: {
      loggedOut: true,
    },
  });
}

export function meController(req: Request, res: Response): void {
  const user = req.authUser!;
  res.status(200).json({
    success: true,
    data: {
      user,
      permissions: getPermissionsForRole(user.role),
    },
  });
}
