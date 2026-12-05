import mongoose, { Document, Model, Schema } from 'mongoose';

export type TransactionStatus = 'SUCCESS' | 'FAILED' | 'RETRYING';
export type AttemptOutcome = 'SUCCESS' | 'FAILED';

export interface ILastAttempt {
  operationKey: string;
  outcome: AttemptOutcome;
  at: Date;
}

export interface ITransaction extends Document {
  transactionId: string;
  amount: number;
  currency: 'INR';
  status: TransactionStatus;
  failureCode: string | null;
  failureReason: string | null;
  retryCount: number;
  lastAttemptOutcome: AttemptOutcome | null;
  simulatedRetryOutcome: AttemptOutcome;
  processedOperationKeys: string[];
  lastAttempt: ILastAttempt | null;
  createdAt: Date;
  updatedAt: Date;
}

const lastAttemptSchema = new Schema<ILastAttempt>(
  {
    operationKey: { type: String, required: true },
    outcome: { type: String, enum: ['SUCCESS', 'FAILED'], required: true },
    at: { type: Date, required: true },
  },
  { _id: false },
);

const transactionSchema = new Schema<ITransaction>(
  {
    transactionId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      match: /^TXN-\d+$/,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      enum: ['INR'],
      required: true,
      default: 'INR',
    },
    status: {
      type: String,
      enum: ['SUCCESS', 'FAILED', 'RETRYING'],
      required: true,
    },
    failureCode: {
      type: String,
      default: null,
      trim: true,
    },
    failureReason: {
      type: String,
      default: null,
      trim: true,
    },
    retryCount: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    lastAttemptOutcome: {
      type: String,
      enum: ['SUCCESS', 'FAILED', null],
      default: null,
    },
    simulatedRetryOutcome: {
      type: String,
      enum: ['SUCCESS', 'FAILED'],
      required: true,
      default: 'SUCCESS',
      select: false,
    },
    processedOperationKeys: {
      type: [String],
      required: true,
      default: [],
    },
    lastAttempt: {
      type: lastAttemptSchema,
      default: null,
    },
    createdAt: {
      type: Date,
      required: true,
      default: () => new Date(),
    },
  },
  {
    timestamps: { createdAt: false, updatedAt: true },
  },
);

transactionSchema.index({ status: 1, createdAt: -1 });

export const TransactionModel: Model<ITransaction> =
  mongoose.models.Transaction || mongoose.model<ITransaction>('Transaction', transactionSchema);
