import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export type AuditDecision = 'ALLOWED' | 'DENIED' | 'APPROVED' | 'REJECTED';
export type AuditResult = 'SUCCESS' | 'FAILURE' | 'PENDING';

export interface IAuditLog extends Document {
  eventId: string;
  workflowId: Types.ObjectId | null;
  userId: Types.ObjectId;
  action: string;
  permission: string;
  decision: AuditDecision;
  result: AuditResult;
  metadata: Record<string, unknown>;
  timestamp: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    eventId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    workflowId: {
      type: Schema.Types.ObjectId,
      ref: 'WorkflowRun',
      default: null,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    permission: {
      type: String,
      required: true,
      trim: true,
    },
    decision: {
      type: String,
      enum: ['ALLOWED', 'DENIED', 'APPROVED', 'REJECTED'],
      required: true,
    },
    result: {
      type: String,
      enum: ['SUCCESS', 'FAILURE', 'PENDING'],
      required: true,
    },
    metadata: {
      type: Schema.Types.Mixed,
      required: true,
      default: {},
    },
    timestamp: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
  },
  {
    timestamps: false,
  },
);

auditLogSchema.index({ workflowId: 1, timestamp: -1 });
auditLogSchema.index({ userId: 1, timestamp: -1 });

export const AuditLogModel: Model<IAuditLog> =
  mongoose.models.AuditLog || mongoose.model<IAuditLog>('AuditLog', auditLogSchema);
