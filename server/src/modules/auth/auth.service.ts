import crypto from 'node:crypto';
import { CookieOptions } from 'express';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../../config/env';
import { getPermissionsForRole, Permission } from '../../config/permissions';
import { UserModel, UserRole, UserStatus } from '../../models/User.model';
import { verifyPasswordScrypt } from '../../utils/password';
import { recordAuditEvent } from '../audit/audit.service';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
}

export class AuthError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function getAuthCookieOptions(): CookieOptions {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  };
}

export function getCsrfCookieOptions(): CookieOptions {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: false,
    secure: isProd,
    sameSite: isProd ? 'strict' : 'lax',
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  };
}

export async function loginUser(
  email: string,
  password: string,
): Promise<{ token: string; user: PublicUser; permissions: readonly Permission[] }> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user) {
    throw new AuthError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const passwordValid = verifyPasswordScrypt(password, user.passwordHash);
  if (!passwordValid) {
    await recordAuditEvent({
      userId: user._id,
      action: 'AUTH_LOGIN',
      permission: 'auth:login',
      decision: 'DENIED',
      result: 'FAILURE',
      metadata: { reason: 'INVALID_PASSWORD' },
    });
    throw new AuthError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (user.status !== 'ACTIVE') {
    await recordAuditEvent({
      userId: user._id,
      action: 'AUTH_LOGIN',
      permission: 'auth:login',
      decision: 'DENIED',
      result: 'FAILURE',
      metadata: { reason: 'ACCOUNT_DISABLED' },
    });
    throw new AuthError(403, 'ACCOUNT_DISABLED', 'Account is disabled');
  }

  const signOptions: SignOptions = {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    issuer: 'navora-api',
    audience: 'navora-client',
  };

  const token = jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
    },
    env.JWT_SECRET,
    signOptions,
  );

  await recordAuditEvent({
    userId: user._id,
    action: 'AUTH_LOGIN',
    permission: 'auth:login',
    decision: 'ALLOWED',
    result: 'SUCCESS',
    metadata: { role: user.role },
  });

  const publicUser: PublicUser = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status,
  };

  return {
    token,
    user: publicUser,
    permissions: getPermissionsForRole(user.role),
  };
}
