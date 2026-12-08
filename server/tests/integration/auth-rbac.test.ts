process.env.NODE_ENV = 'test';
process.env.PORT = '4001';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/navora-test';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_characters_long';
process.env.JWT_EXPIRES_IN = '1h';
process.env.AUTH_COOKIE_NAME = 'navora_auth';
process.env.CSRF_COOKIE_NAME = 'navora_csrf';
process.env.AI_PROVIDER = 'mock';

import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import request from 'supertest';
import { createApp } from '../../src/app';
import { jwtExpiresInSchema } from '../../src/config/env';
import { AuditLogModel } from '../../src/models/AuditLog.model';
import { SessionModel } from '../../src/models/Session.model';
import { UserModel } from '../../src/models/User.model';
import { sanitizeAuditMetadata } from '../../src/modules/audit/audit.service';
import { hashPasswordScrypt } from '../../src/seeds/seedUtils';
import { asyncHandler } from '../../src/utils/asyncHandler';
import { verifyPasswordScrypt } from '../../src/utils/password';

let mongoServer: MongoMemoryServer;
const app = createApp();

function extractCookieValue(setCookieHeaders: string[] | undefined, cookieName: string): string | null {
  if (!setCookieHeaders) return null;
  for (const header of setCookieHeaders) {
    if (header.startsWith(`${cookieName}=`)) {
      return header.split(';')[0].slice(cookieName.length + 1);
    }
  }
  return null;
}

async function fetchCsrf(): Promise<string> {
  const csrfRes = await request(app).get('/api/v1/auth/csrf');
  return csrfRes.body.data.csrfToken as string;
}

async function loginAs(email: string, password: string) {
  const initialCsrf = await fetchCsrf();
  const res = await request(app)
    .post('/api/v1/auth/login')
    .set('Cookie', [`navora_csrf=${initialCsrf}`])
    .set('X-CSRF-Token', initialCsrf)
    .send({ email, password });

  const cookies = res.headers['set-cookie'] as unknown as string[] | undefined;
  const authCookie = extractCookieValue(cookies, 'navora_auth');
  const csrfCookie = extractCookieValue(cookies, 'navora_csrf');
  return { res, cookies, authCookie, csrfCookie, initialCsrf };
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await UserModel.syncIndexes();
  await AuditLogModel.syncIndexes();

  await UserModel.create([
    {
      name: 'Test Viewer',
      email: 'viewer@navora.dev',
      passwordHash: hashPasswordScrypt('ViewerPass#2026'),
      role: 'VIEWER',
      status: 'ACTIVE',
    },
    {
      name: 'Test Support',
      email: 'support@navora.dev',
      passwordHash: hashPasswordScrypt('SupportPass#2026'),
      role: 'SUPPORT',
      status: 'ACTIVE',
    },
    {
      name: 'Test Admin',
      email: 'admin@navora.dev',
      passwordHash: hashPasswordScrypt('AdminPass#2026'),
      role: 'ADMIN',
      status: 'ACTIVE',
    },
    {
      name: 'Disabled User',
      email: 'disabled@navora.dev',
      passwordHash: hashPasswordScrypt('DisabledPass#2026'),
      role: 'SUPPORT',
      status: 'DISABLED',
    },
  ]);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) {
    await mongoServer.stop();
  }
});

describe('M3 Authentication, CSRF, CORS, and RBAC', () => {
  it('1. Successful login with valid CSRF rotates CSRF token, sets httpOnly auth cookie, and never exposes JWT or passwordHash', async () => {
    const { res, cookies, authCookie, csrfCookie, initialCsrf } = await loginAs(
      'viewer@navora.dev',
      'ViewerPass#2026',
    );

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('viewer@navora.dev');
    expect(res.body.data.user.role).toBe('VIEWER');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.token).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('passwordHash');
    expect(JSON.stringify(res.body)).not.toContain('scrypt$');

    expect(authCookie).toBeTruthy();
    expect(csrfCookie).toBeTruthy();
    expect(csrfCookie).not.toBe(initialCsrf);

    const authHeader = cookies?.find((c) => c.startsWith('navora_auth='));
    expect(authHeader).toContain('HttpOnly');
  });

  it('2. Login without CSRF token returns 403 CSRF_INVALID', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'viewer@navora.dev', password: 'ViewerPass#2026' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('3. Login with invalid CSRF token returns 403 CSRF_INVALID', async () => {
    const initialCsrf = await fetchCsrf();
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Cookie', [`navora_csrf=${initialCsrf}`])
      .set('X-CSRF-Token', 'invalid_csrf_token')
      .send({ email: 'viewer@navora.dev', password: 'ViewerPass#2026' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CSRF_INVALID');
  });

  it('4. Invalid password returns generic 401 and logs DENIED audit event', async () => {
    const { res } = await loginAs('viewer@navora.dev', 'WrongPassword!');

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(res.body.error.message).toBe('Invalid email or password');

    const latestAudit = await AuditLogModel.findOne({ action: 'AUTH_LOGIN', decision: 'DENIED' })
      .sort({ timestamp: -1 })
      .lean();
    expect(latestAudit).toBeTruthy();
  });

  it('5. Unknown email returns the same generic 401 message', async () => {
    const { res } = await loginAs('nobody@navora.dev', 'SomePassword#1');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(res.body.error.message).toBe('Invalid email or password');
  });

  it('6. Disabled user is rejected on login and on active session check', async () => {
    const { res } = await loginAs('disabled@navora.dev', 'DisabledPass#2026');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED');

    const disabledUser = await UserModel.findOne({ email: 'disabled@navora.dev' }).lean();
    const disabledSessionId = 'disabled-session-jti-1';
    await SessionModel.create({
      sessionId: disabledSessionId,
      userId: disabledUser!._id,
      expiresAt: new Date(Date.now() + 3600_000),
      revokedAt: null,
    });
    const forgedTokenForDisabled = jwt.sign(
      { sub: String(disabledUser!._id), role: 'SUPPORT' },
      process.env.JWT_SECRET!,
      { expiresIn: '1h', issuer: 'navora-api', audience: 'navora-client', jwtid: disabledSessionId },
    );

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`navora_auth=${forgedTokenForDisabled}`]);

    expect(meRes.status).toBe(403);
    expect(meRes.body.error.code).toBe('ACCOUNT_DISABLED');
  });

  it('7. Missing authentication cookie returns 401', async () => {
    const res = await request(app).get('/api/v1/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('8. Invalid / tampered JWT returns 401 INVALID_TOKEN', async () => {
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', ['navora_auth=tampered.jwt.token']);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('9. Malformed JWT subject returns 401 INVALID_TOKEN instead of unhandled exception', async () => {
    const badSubToken = jwt.sign(
      { sub: 'not-a-valid-object-id', role: 'ADMIN' },
      process.env.JWT_SECRET!,
      { expiresIn: '1h', issuer: 'navora-api', audience: 'navora-client' },
    );

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`navora_auth=${badSubToken}`]);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('10. Expired JWT returns 401 TOKEN_EXPIRED', async () => {
    const viewer = await UserModel.findOne({ email: 'viewer@navora.dev' }).lean();
    const expiredToken = jwt.sign(
      { sub: String(viewer!._id), role: 'VIEWER' },
      process.env.JWT_SECRET!,
      { expiresIn: -10, issuer: 'navora-api', audience: 'navora-client' },
    );

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`navora_auth=${expiredToken}`]);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  it('11. Database failure during authentication returns controlled 500 response', async () => {
    const { authCookie } = await loginAs('viewer@navora.dev', 'ViewerPass#2026');
    const spy = jest.spyOn(UserModel, 'findById').mockImplementationOnce(() => {
      throw new Error('Simulated DB failure');
    });

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`navora_auth=${authCookie}`]);

    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INTERNAL_SERVER_ERROR');
  });

  it('12. Authenticated /me returns user and permissions without passwordHash', async () => {
    const { authCookie } = await loginAs('support@navora.dev', 'SupportPass#2026');
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`navora_auth=${authCookie}`]);

    expect(res.status).toBe(200);
    expect(res.body.data.user.email).toBe('support@navora.dev');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(res.body.data.permissions).toEqual([
      'products:read',
      'products:compare',
      'transactions:read',
      'payments:retry:request',
    ]);
  });

  it('13. Successful logout clears auth & CSRF cookies', async () => {
    const { authCookie, csrfCookie } = await loginAs('viewer@navora.dev', 'ViewerPass#2026');

    const res = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [`navora_auth=${authCookie}`, `navora_csrf=${csrfCookie}`])
      .set('X-CSRF-Token', csrfCookie!);

    expect(res.status).toBe(200);
    expect(res.body.data.loggedOut).toBe(true);

    const setCookies = res.headers['set-cookie'] as unknown as string[];
    const clearedAuth = setCookies.find((c) => c.startsWith('navora_auth='));
    const clearedCsrf = setCookies.find((c) => c.startsWith('navora_csrf='));
    expect(clearedAuth).toContain('navora_auth=;');
    expect(clearedCsrf).toContain('navora_csrf=;');
  });

  it('14. Viewer role permissions: allows reads/compare, blocks retry request and approve', async () => {
    const { authCookie, csrfCookie } = await loginAs('viewer@navora.dev', 'ViewerPass#2026');
    const cookieHeader = [`navora_auth=${authCookie}`, `navora_csrf=${csrfCookie}`];

    const r1 = await request(app).get('/api/v1/rbac/check/products-read').set('Cookie', cookieHeader);
    const r2 = await request(app).get('/api/v1/rbac/check/products-compare').set('Cookie', cookieHeader);
    const r3 = await request(app).get('/api/v1/rbac/check/transactions-read').set('Cookie', cookieHeader);
    const r4 = await request(app)
      .post('/api/v1/rbac/check/retry-request')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfCookie!);
    const r5 = await request(app)
      .post('/api/v1/rbac/check/retry-approve')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfCookie!);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    expect(r4.status).toBe(403);
    expect(r5.status).toBe(403);
  });

  it('15. Support role permissions: allows retry request, blocks retry approve', async () => {
    const { authCookie, csrfCookie } = await loginAs('support@navora.dev', 'SupportPass#2026');
    const cookieHeader = [`navora_auth=${authCookie}`, `navora_csrf=${csrfCookie}`];

    const rReq = await request(app)
      .post('/api/v1/rbac/check/retry-request')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfCookie!);
    const rApp = await request(app)
      .post('/api/v1/rbac/check/retry-approve')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfCookie!);

    expect(rReq.status).toBe(200);
    expect(rApp.status).toBe(403);
  });

  it('16. Admin role permissions: allows all five capabilities', async () => {
    const { authCookie, csrfCookie } = await loginAs('admin@navora.dev', 'AdminPass#2026');
    const cookieHeader = [`navora_auth=${authCookie}`, `navora_csrf=${csrfCookie}`];

    const r1 = await request(app).get('/api/v1/rbac/check/products-read').set('Cookie', cookieHeader);
    const r2 = await request(app).get('/api/v1/rbac/check/products-compare').set('Cookie', cookieHeader);
    const r3 = await request(app).get('/api/v1/rbac/check/transactions-read').set('Cookie', cookieHeader);
    const r4 = await request(app)
      .post('/api/v1/rbac/check/retry-request')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfCookie!);
    const r5 = await request(app)
      .post('/api/v1/rbac/check/retry-approve')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfCookie!);

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(200);
    expect(r4.status).toBe(200);
    expect(r5.status).toBe(200);
  });

  it('17. CSRF protection on authenticated POST: rejects missing or invalid token, accepts valid token', async () => {
    const { authCookie, csrfCookie } = await loginAs('admin@navora.dev', 'AdminPass#2026');
    const cookieHeader = [`navora_auth=${authCookie}`, `navora_csrf=${csrfCookie}`];

    const missingCsrf = await request(app)
      .post('/api/v1/rbac/check/retry-approve')
      .set('Cookie', cookieHeader);
    expect(missingCsrf.status).toBe(403);
    expect(missingCsrf.body.error.code).toBe('CSRF_INVALID');

    const invalidCsrf = await request(app)
      .post('/api/v1/rbac/check/retry-approve')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', 'wrong_csrf_token_value');
    expect(invalidCsrf.status).toBe(403);
    expect(invalidCsrf.body.error.code).toBe('CSRF_INVALID');

    const validCsrf = await request(app)
      .post('/api/v1/rbac/check/retry-approve')
      .set('Cookie', cookieHeader)
      .set('X-CSRF-Token', csrfCookie!);
    expect(validCsrf.status).toBe(200);
  });

  it('18. CORS rejects untrusted origins with 403 CORS_FORBIDDEN', async () => {
    const res = await request(app)
      .get('/api/v1/health')
      .set('Origin', 'https://untrusted-site.example.com');

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('CORS_FORBIDDEN');
  });

  it('19. Password verification rejects malformed and odd-length hex hashes', () => {
    expect(verifyPasswordScrypt('ViewerPass#2026', 'invalid-format')).toBe(false);
    expect(verifyPasswordScrypt('ViewerPass#2026', 'scrypt$abc$1234')).toBe(false);
    // 127 hex chars (odd length)
    expect(verifyPasswordScrypt('ViewerPass#2026', `scrypt$abcd$${'a'.repeat(127)}`)).toBe(false);
    // 126 hex chars (even length, wrong byte length)
    expect(verifyPasswordScrypt('ViewerPass#2026', `scrypt$abcd$${'a'.repeat(126)}`)).toBe(false);
  });

  it('20. Audit metadata sanitization redacts nested sensitive fields inside arrays and handles cycles', () => {
    const cyclic: Record<string, unknown> = { ok: true };
    cyclic.self = cyclic;

    const sanitized = sanitizeAuditMetadata({
      items: [
        { user: 'alice', password: 'secret', nested: [{ jwt: 'abc.def.ghi', safe: 1 }] },
        { apiKey: 'sk-1234', csrfToken: 'tok' },
      ],
      cyclic,
    });

    const items = sanitized.items as Array<Record<string, unknown>>;
    expect(items[0].password).toBe('[REDACTED]');
    expect(items[0].user).toBe('alice');
    const nested = items[0].nested as Array<Record<string, unknown>>;
    expect(nested[0].jwt).toBe('[REDACTED]');
    expect(nested[0].safe).toBe(1);
    expect(items[1].apiKey).toBe('[REDACTED]');
    expect(items[1].csrfToken).toBe('[REDACTED]');
    expect((sanitized.cyclic as Record<string, unknown>).self).toBe('[CIRCULAR]');
  });

  it('21. JWT with a string payload returns 401 INVALID_TOKEN', async () => {
    const spy = jest.spyOn(jwt, 'verify').mockReturnValueOnce('plain-string-payload' as never);

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', ['navora_auth=any.token.value']);

    spy.mockRestore();
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_TOKEN');
  });

  it('22. JWT expiration validation rejects unitless, zero, and oversized durations, accepts valid explicit durations', () => {
    expect(jwtExpiresInSchema.safeParse('120').success).toBe(false);
    expect(jwtExpiresInSchema.safeParse('0s').success).toBe(false);
    expect(jwtExpiresInSchema.safeParse('0d').success).toBe(false);
    expect(jwtExpiresInSchema.safeParse('8d').success).toBe(false);
    expect(jwtExpiresInSchema.safeParse('-1h').success).toBe(false);

    expect(jwtExpiresInSchema.safeParse('15m').success).toBe(true);
    expect(jwtExpiresInSchema.safeParse('1h').success).toBe(true);
    expect(jwtExpiresInSchema.safeParse('1d').success).toBe(true);
    expect(jwtExpiresInSchema.safeParse('7d').success).toBe(true);
  });

  it('23. asyncHandler forwards both synchronous exceptions and rejected promises to next(err)', async () => {
    const syncError = new Error('Sync boom');
    const asyncError = new Error('Async boom');

    const syncNext = jest.fn() as unknown as NextFunction;
    const asyncNext = jest.fn() as unknown as NextFunction;

    const syncHandler = asyncHandler(() => {
      throw syncError;
    });
    const rejectedHandler = asyncHandler(async () => {
      throw asyncError;
    });

    syncHandler({} as Request, {} as Response, syncNext);
    rejectedHandler({} as Request, {} as Response, asyncNext);

    await new Promise((resolve) => setImmediate(resolve));

    expect(syncNext).toHaveBeenCalledWith(syncError);
    expect(asyncNext).toHaveBeenCalledWith(asyncError);
  });

  it('24. Audit sanitizer preserves shared non-cyclic references while marking genuine cycles', () => {
    const shared = { status: 'safe', token: 'secret-tok' };
    const sanitized = sanitizeAuditMetadata({
      first: shared,
      second: shared,
    });

    expect(sanitized.first).toEqual({ status: 'safe', token: '[REDACTED]' });
    expect(sanitized.second).toEqual({ status: 'safe', token: '[REDACTED]' });
  });

  it('25. Malformed JSON body returns 400 INVALID_JSON without stack trace', async () => {
    const res = await request(app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": "broken"');

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('INVALID_JSON');
    expect(res.body.stack).toBeUndefined();
  });

  it('26. Logout revokes server-side session and blocks JWT replay while leaving other active sessions valid', async () => {
    const sessionA = await loginAs('viewer@navora.dev', 'ViewerPass#2026');
    const sessionB = await loginAs('viewer@navora.dev', 'ViewerPass#2026');

    expect(sessionA.res.status).toBe(200);
    expect(sessionB.res.status).toBe(200);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', [`navora_auth=${sessionA.authCookie}`, `navora_csrf=${sessionA.csrfCookie}`])
      .set('X-CSRF-Token', sessionA.csrfCookie!);
    expect(logoutRes.status).toBe(200);

    const replayA = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`navora_auth=${sessionA.authCookie}`]);
    expect(replayA.status).toBe(401);
    expect(replayA.body.error.code).toBe('SESSION_REVOKED');

    const activeB = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`navora_auth=${sessionB.authCookie}`]);
    expect(activeB.status).toBe(200);
    expect(activeB.body.data.user.email).toBe('viewer@navora.dev');
  });

  it('27. Session lookup DB failure fails closed on protected routes', async () => {
    const session = await loginAs('viewer@navora.dev', 'ViewerPass#2026');
    const spy = jest.spyOn(SessionModel, 'findOne').mockImplementationOnce(() => {
      throw new Error('Simulated session store failure');
    });

    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`navora_auth=${session.authCookie}`]);

    spy.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.success).toBe(false);
  });

  it('28. Authenticated API responses include Cache-Control: no-store and security headers', async () => {
    const session = await loginAs('viewer@navora.dev', 'ViewerPass#2026');
    const res = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', [`navora_auth=${session.authCookie}`]);

    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});
