import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { requireCsrf } from '../../middleware/csrf';
import { authRateLimiter } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import { asyncHandler } from '../../utils/asyncHandler';
import {
  getCsrfController,
  loginController,
  logoutController,
  meController,
} from './auth.controller';
import { loginSchema } from './auth.schema';

export const authRouter = Router();

authRouter.get('/csrf', getCsrfController);
authRouter.post(
  '/login',
  authRateLimiter,
  requireCsrf,
  validateBody(loginSchema),
  asyncHandler(loginController),
);
authRouter.post('/logout', authenticate, requireCsrf, asyncHandler(logoutController));
authRouter.get('/me', authenticate, meController);
