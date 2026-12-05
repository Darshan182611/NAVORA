import mongoose, { Document, Model, Schema, Types } from 'mongoose';

export type ApprovalDecision = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface IApproval extends Document {
  workflowId: Types.ObjectId;
  stepId: string;
  requestedBy: Types.ObjectId;
  approverId: Types.ObjectId | null;
  decision: ApprovalDecision;
  comment: string | null;
  decidedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const approvalSchema = new Schema<IApproval>(
  {
    workflowId: {
      type: Schema.Types.ObjectId,
      ref: 'WorkflowRun',
      required: true,
    },
    stepId: {
      type: String,
      required: true,
      trim: true,
    },
    requestedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    approverId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    decision: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'],
      required: true,
      default: 'PENDING',
    },
    comment: {
      type: String,
      default: null,
      trim: true,
      maxlength: 500,
    },
    decidedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

approvalSchema.index({ workflowId: 1, stepId: 1 }, { unique: true });
approvalSchema.index({ decision: 1, createdAt: -1 });

export const ApprovalModel: Model<IApproval> =
  mongoose.models.Approval || mongoose.model<IApproval>('Approval', approvalSchema);
