import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

// Load server/.env first, then fallback to root .env if present
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../.env') });

const UNIT_TO_SECONDS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86400,
  w: 604800,
};

const MAX_JWT_LIFETIME_SECONDS = 7 * 24 * 60 * 60; // 7 days

export const jwtExpiresInSchema = z
  .string()
  .trim()
  .refine((val) => {
    const match = /^(\d+)(s|m|h|d|w)$/i.exec(val);
    if (!match) return false;
    const amount = Number(match[1]);
    const unit = match[2].toLowerCase();
    if (!Number.isSafeInteger(amount) || amount <= 0) return false;
    const totalSeconds = amount * UNIT_TO_SECONDS[unit];
    return totalSeconds > 0 && totalSeconds <= MAX_JWT_LIFETIME_SECONDS;
  }, 'JWT_EXPIRES_IN must be a positive duration with explicit unit (s/m/h/d/w) up to 7d');

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    CORS_ORIGIN: z.string().url('CORS_ORIGIN must be a valid URL'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    INTENT_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
    JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
    JWT_EXPIRES_IN: jwtExpiresInSchema.default('1d'),
    AUTH_COOKIE_NAME: z.string().min(1).default('navora_auth'),
    CSRF_COOKIE_NAME: z.string().min(1).default('navora_csrf'),
    COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).optional(),
    DEFAULT_CURRENCY: z.literal('INR').default('INR'),
    DEFAULT_TIMEZONE: z.literal('Asia/Kolkata').default('Asia/Kolkata'),
    AI_PROVIDER: z.enum(['mock', 'gemini']).default('mock'),
    GEMINI_MODEL: z.string().min(1).default('gemini-3.5-flash-lite'),
    GEMINI_API_KEY: z.string().optional(),
    GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && data.JWT_SECRET.length < 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET must be at least 32 characters in production',
      });
    }
    if (
      data.AI_PROVIDER === 'gemini' &&
      (!data.GEMINI_API_KEY || data.GEMINI_API_KEY.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['GEMINI_API_KEY'],
        message: 'GEMINI_API_KEY is required when AI_PROVIDER=gemini',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
