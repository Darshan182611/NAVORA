import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export type WorkflowStatus =
  | 'PENDING'
  | 'VALIDATING'
  | 'AWAITING_APPROVAL'
  | 'RUNNING'
  | 'VERIFYING'
  | 'RECOVERING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type WorkflowStepStatus =
  | 'PENDING'
  | 'CLAIMED'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type WorkflowType =
  | 'PRODUCT_COMPARISON'
  | 'PAYMENT_INVESTIGATION'
  | 'PAYMENT_RETRY'
  | 'UNSUPPORTED';

export interface IPendingAuditReconciliation {
  intentEventId: string;
  operationKey: string;
  action: string;
  permission: string;
  decision: 'ALLOWED' | 'DENIED' | 'APPROVED' | 'REJECTED';
  outcome: Record<string, unknown>;
}

export interface IWorkflowStep {
  stepId: string;
  action: string;
  input: Record<string, unknown>;
  output?: unknown;
  status: WorkflowStepStatus;
  attempts: number;
  idempotencyKey?: string;
  executionClaimId?: string | null;
  claimedAt?: Date | null;
  leaseExpiresAt?: Date | null;
  pendingAuditReconciliation?: IPendingAuditReconciliation | null;
  verified: boolean;
  error?: string | null;
  startedAt?: Date | null;
  completedAt?: Date | null;
}

export interface IInterpretedIntent {
  workflowType: WorkflowType;
  intentSummary: string;
  needsClarification: boolean;
  clarificationQuestion: string | null;
}

export interface IWorkflowRun extends Document {
  userId: Types.ObjectId;
  rawPrompt: string;
  interpretedIntent: IInterpretedIntent;
  status: WorkflowStatus;
  steps: IWorkflowStep[];
  errorCode: string | null;
  error: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const pendingAuditReconciliationSchema = new Schema<IPendingAuditReconciliation>(
  {
    intentEventId: { type: String, required: true },
    operationKey: { type: String, required: true },
    action: { type: String, required: true },
    permission: { type: String, required: true },
    decision: {
      type: String,
      enum: ['ALLOWED', 'DENIED', 'APPROVED', 'REJECTED'],
      required: true,
    },
    outcome: { type: Schema.Types.Mixed, required: true, default: {} },
  },
  { _id: false },
);

const workflowStepSchema = new Schema<IWorkflowStep>(
  {
    stepId: { type: String, required: true },
    action: { type: String, required: true },
    input: { type: Schema.Types.Mixed, required: true, default: {} },
    output: { type: Schema.Types.Mixed, default: null },
    status: {
      type: String,
      enum: ['PENDING', 'CLAIMED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED'],
      required: true,
      default: 'PENDING',
    },
    attempts: { type: Number, required: true, default: 0, min: 0 },
    idempotencyKey: { type: String },
    executionClaimId: { type: String, default: null },
    claimedAt: { type: Date, default: null },
    leaseExpiresAt: { type: Date, default: null },
    pendingAuditReconciliation: {
      type: pendingAuditReconciliationSchema,
      default: null,
    },
    verified: { type: Boolean, required: true, default: false },
    error: { type: String, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
  },
  { _id: false },
);

const interpretedIntentSchema = new Schema<IInterpretedIntent>(
  {
    workflowType: {
      type: String,
      enum: ['PRODUCT_COMPARISON', 'PAYMENT_INVESTIGATION', 'PAYMENT_RETRY', 'UNSUPPORTED'],
      required: true,
    },
    intentSummary: { type: String, required: true, trim: true },
    needsClarification: { type: Boolean, required: true, default: false },
    clarificationQuestion: { type: String, default: null },
  },
  { _id: false },
);

const workflowRunSchema = new Schema<IWorkflowRun>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    rawPrompt: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    interpretedIntent: {
      type: interpretedIntentSchema,
      required: true,
    },
    status: {
      type: String,
      enum: [
        'PENDING',
        'VALIDATING',
        'AWAITING_APPROVAL',
        'RUNNING',
        'VERIFYING',
        'RECOVERING',
        'COMPLETED',
        'FAILED',
        'CANCELLED',
      ],
      required: true,
      default: 'PENDING',
    },
    steps: {
      type: [workflowStepSchema],
      required: true,
      default: [],
    },
    errorCode: {
      type: String,
      default: null,
    },
    error: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

workflowRunSchema.index({ userId: 1, createdAt: -1 });
workflowRunSchema.index({ status: 1, createdAt: -1 });

export const WorkflowRunModel: Model<IWorkflowRun> =
  mongoose.models.WorkflowRun || mongoose.model<IWorkflowRun>('WorkflowRun', workflowRunSchema);
