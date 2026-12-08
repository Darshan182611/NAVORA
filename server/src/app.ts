import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { getDatabaseStatus } from './config/db';
import { env } from './config/env';
import { apiRateLimiter } from './middleware/rateLimit';
import { authRouter } from './modules/auth/auth.routes';
import { rbacRouter } from './modules/auth/rbac.routes';
import { approvalsRouter, workflowsRouter } from './modules/workflows/workflows.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || origin === env.CORS_ORIGIN) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS_ORIGIN_NOT_ALLOWED'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
    }),
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    next();
  });
  app.use('/api', apiRateLimiter);

  app.get('/api/v1/health', (_req, res) => {
    const dbStatus = getDatabaseStatus();
    const isHealthy = dbStatus === 'connected';

    res.status(isHealthy ? 200 : 503).json({
      success: isHealthy,
      data: {
        status: isHealthy ? 'ok' : 'degraded',
        service: 'navora-server',
        environment: env.NODE_ENV,
        db: dbStatus,
        aiMode: env.AI_PROVIDER === 'mock' ? 'demo_fallback' : 'gemini_live',
        locale: {
          currency: env.DEFAULT_CURRENCY,
          timezone: env.DEFAULT_TIMEZONE,
        },
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/rbac', rbacRouter);
  app.use('/api/v1/workflows', workflowsRouter);
  app.use('/api/v1/approvals', approvalsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  app.use((err: Error & { status?: number; statusCode?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
    if (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
      res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body',
        },
      });
      return;
    }

    if (err.message === 'CORS_ORIGIN_NOT_ALLOWED') {
      res.status(403).json({
        success: false,
        error: {
          code: 'CORS_FORBIDDEN',
          message: 'Origin not allowed by CORS policy',
        },
      });
      return;
    }

    if (env.NODE_ENV !== 'production') {
      console.error('[error]', err);
    }

    res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
    });
  });

  return app;
}
