import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { AuditDecision, AuditLogModel, AuditResult } from '../../models/AuditLog.model';

const SENSITIVE_KEY_PATTERN =
  /password|hash|token|jwt|secret|cookie|authorization|apikey|api_key|csrf|card|cvv/i;
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeValue(value: unknown, seen: WeakSet<object>): unknown {
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object') {
    if (seen.has(value)) {
      return '[CIRCULAR]';
    }
    seen.add(value);
    try {
      if (Array.isArray(value)) {
        return value.map((item) => sanitizeValue(item, seen));
      }
      return sanitizeObject(value as Record<string, unknown>, seen);
    } finally {
      seen.delete(value);
    }
  }
  return String(value);
}

function sanitizeObject(
  input: Record<string, unknown>,
  seen: WeakSet<object>,
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [key, value] of Object.entries(input)) {
    if (UNSAFE_OBJECT_KEYS.has(key)) {
      continue;
    }
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = sanitizeValue(value, seen);
    }
  }
  return sanitized;
}

export function sanitizeAuditMetadata(
  input: Record<string, unknown> | undefined,
): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  const seen = new WeakSet<object>();
  seen.add(input);
  return sanitizeObject(input, seen);
}

export interface RecordAuditEventInput {
  workflowId?: Types.ObjectId | string | null;
  userId: Types.ObjectId | string;
  action: string;
  permission: string;
  decision: AuditDecision;
  result: AuditResult;
  metadata?: Record<string, unknown>;
}

/**
 * Append-only audit event writer.
 * Deliberately catches persistence errors so audit logging failures never
 * alter authorization outcomes or crash request handling.
 */
export async function recordDurableAuditEvent(input: RecordAuditEventInput): Promise<string> {
  const eventId = crypto.randomUUID();
  await AuditLogModel.create({
    eventId,
    workflowId: input.workflowId ? new Types.ObjectId(String(input.workflowId)) : null,
    userId: new Types.ObjectId(String(input.userId)),
    action: input.action,
    permission: input.permission,
    decision: input.decision,
    result: input.result,
    metadata: sanitizeAuditMetadata(input.metadata),
    timestamp: new Date(),
  });
  return eventId;
}

export async function recordAuditEvent(input: RecordAuditEventInput): Promise<void> {
  try {
    await recordDurableAuditEvent(input);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown audit write error';
    console.error(`[audit] Failed to record audit event (${input.action}): ${message}`);
  }
}
