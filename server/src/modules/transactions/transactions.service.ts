import { AttemptOutcome, ITransaction, TransactionModel, TransactionStatus } from '../../models/Transaction.model';
import { RelativeDateRange, resolveIstDateInterval } from '../../utils/dateRange';

export interface PublicTransactionDto {
  id: string;
  transactionId: string;
  amount: number;
  currency: 'INR';
  status: TransactionStatus;
  failureCode: string | null;
  failureReason: string | null;
  retryCount: number;
  lastAttemptOutcome: AttemptOutcome | null;
  lastAttemptAt: string | null;
  createdAt: string;
}

/**
 * Explicit DTO serializer that strips internal simulation config (simulatedRetryOutcome)
 * and internal idempotency tracking (processedOperationKeys) from all API responses.
 */
export function toTransactionDto(
  doc: Pick<
    ITransaction,
    | '_id'
    | 'transactionId'
    | 'amount'
    | 'currency'
    | 'status'
    | 'failureCode'
    | 'failureReason'
    | 'retryCount'
    | 'lastAttemptOutcome'
    | 'lastAttempt'
    | 'createdAt'
  >,
): PublicTransactionDto {
  return {
    id: String(doc._id),
    transactionId: doc.transactionId,
    amount: doc.amount,
    currency: doc.currency,
    status: doc.status,
    failureCode: doc.failureCode,
    failureReason: doc.failureReason,
    retryCount: doc.retryCount,
    lastAttemptOutcome: doc.lastAttemptOutcome,
    lastAttemptAt: doc.lastAttempt?.at ? new Date(doc.lastAttempt.at).toISOString() : null,
    createdAt: new Date(doc.createdAt).toISOString(),
  };
}

export interface ListTransactionsParams {
  status?: TransactionStatus;
  relativeDate?: RelativeDateRange;
  limit?: number;
  page?: number;
}

export async function listTransactions(params: ListTransactionsParams): Promise<{
  transactions: PublicTransactionDto[];
  total: number;
  page: number;
  limit: number;
}> {
  const filter: Record<string, unknown> = {};
  if (params.status) {
    filter.status = params.status;
  }
  if (params.relativeDate) {
    const interval = resolveIstDateInterval(params.relativeDate);
    filter.createdAt = { $gte: interval.start, $lt: interval.end };
  }

  const limit = Math.min(Math.max(params.limit ?? 20, 1), 50);
  const page = Math.max(params.page ?? 1, 1);
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    TransactionModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    TransactionModel.countDocuments(filter),
  ]);

  return {
    transactions: docs.map(toTransactionDto),
    total,
    page,
    limit,
  };
}

export async function getTransactionDetails(
  transactionId: string,
): Promise<PublicTransactionDto | null> {
  const doc = await TransactionModel.findOne({
    transactionId: transactionId.trim().toUpperCase(),
  }).lean();
  return doc ? toTransactionDto(doc) : null;
}

export interface FailureReasonSummary {
  failureCode: string;
  count: number;
  totalAmountInr: number;
  sampleReason: string | null;
}

export async function analyzeFailureReasons(params: {
  relativeDate: RelativeDateRange;
  topN: number;
}): Promise<{
  relativeDate: RelativeDateRange;
  intervalUtc: { start: string; end: string };
  totalFailed: number;
  topReasons: FailureReasonSummary[];
}> {
  const interval = resolveIstDateInterval(params.relativeDate);
  const boundedTopN = Math.min(Math.max(params.topN, 1), 10);

  const matchStage = {
    status: 'FAILED' as const,
    createdAt: { $gte: interval.start, $lt: interval.end },
  };

  const [grouped, totalFailed] = await Promise.all([
    TransactionModel.aggregate<{
      _id: string | null;
      count: number;
      totalAmountInr: number;
      sampleReason: string | null;
    }>([
      { $match: matchStage },
      {
        $group: {
          _id: '$failureCode',
          count: { $sum: 1 },
          totalAmountInr: { $sum: '$amount' },
          sampleReason: { $first: '$failureReason' },
        },
      },
      { $sort: { count: -1, _id: 1 } },
      { $limit: boundedTopN },
    ]),
    TransactionModel.countDocuments(matchStage),
  ]);

  return {
    relativeDate: params.relativeDate,
    intervalUtc: {
      start: interval.start.toISOString(),
      end: interval.end.toISOString(),
    },
    totalFailed,
    topReasons: grouped.map((g) => ({
      failureCode: g._id ?? 'UNKNOWN',
      count: g.count,
      totalAmountInr: g.totalAmountInr,
      sampleReason: g.sampleReason ?? null,
    })),
  };
}

export interface SimulatedRetryResult {
  transactionId: string;
  operationKey: string;
  previousRetryCount: number;
  retryCount: number;
  paymentOutcome: AttemptOutcome;
  transaction: PublicTransactionDto;
}

/**
 * Reconciles whether an operationKey was already applied to a transaction
 * (used during crash recovery before considering execution).
 */
export async function reconcileSimulatedRetry(
  transactionId: string,
  operationKey: string,
): Promise<SimulatedRetryResult | null> {
  const normalizedId = transactionId.trim().toUpperCase();
  const existing = await TransactionModel.findOne({
    transactionId: normalizedId,
    processedOperationKeys: operationKey,
  }).lean();

  if (!existing) {
    return null;
  }

  const outcome: AttemptOutcome =
    existing.lastAttempt?.operationKey === operationKey
      ? existing.lastAttempt.outcome
      : existing.lastAttemptOutcome ?? (existing.status === 'SUCCESS' ? 'SUCCESS' : 'FAILED');

  return {
    transactionId: existing.transactionId,
    operationKey,
    previousRetryCount: Math.max(existing.retryCount - 1, 0),
    retryCount: existing.retryCount,
    paymentOutcome: outcome,
    transaction: toTransactionDto(existing),
  };
}

/**
 * Executes an atomic, concurrency-safe simulated payment retry scoped to MongoDB.
 * Never connects to real payment gateways. Never retries a SUCCESS transaction.
 */
export async function executeSimulatedRetry(
  transactionId: string,
  operationKey: string,
): Promise<SimulatedRetryResult> {
  const normalizedId = transactionId.trim().toUpperCase();

  // Select internal simulatedRetryOutcome only inside this authorized backend service
  const current = await TransactionModel.findOne({ transactionId: normalizedId })
    .select('+simulatedRetryOutcome')
    .lean();

  if (!current) {
    throw new Error(`TRANSACTION_NOT_FOUND:${normalizedId}`);
  }
  if (current.processedOperationKeys.includes(operationKey)) {
    throw new Error(`DUPLICATE_OPERATION:${operationKey}`);
  }
  if (current.status !== 'FAILED') {
    throw new Error(`TRANSACTION_INELIGIBLE:${current.status}`);
  }

  const simulatedOutcome: AttemptOutcome = current.simulatedRetryOutcome ?? 'SUCCESS';
  const nextStatus: TransactionStatus = simulatedOutcome === 'SUCCESS' ? 'SUCCESS' : 'FAILED';
  const nextFailureCode = simulatedOutcome === 'SUCCESS' ? null : current.failureCode ?? 'SIMULATED_DECLINE';
  const nextFailureReason =
    simulatedOutcome === 'SUCCESS'
      ? null
      : current.failureReason ?? 'Simulated retry declined by issuing bank';

  const nowUtc = new Date();

  const updated = await TransactionModel.findOneAndUpdate(
    {
      transactionId: normalizedId,
      status: 'FAILED',
      processedOperationKeys: { $ne: operationKey },
    },
    {
      $inc: { retryCount: 1 },
      $push: { processedOperationKeys: operationKey },
      $set: {
        status: nextStatus,
        failureCode: nextFailureCode,
        failureReason: nextFailureReason,
        lastAttemptOutcome: simulatedOutcome,
        lastAttempt: {
          operationKey,
          outcome: simulatedOutcome,
          at: nowUtc,
        },
      },
    },
    { new: true },
  ).lean();

  if (!updated) {
    throw new Error(`CONCURRENT_OR_INELIGIBLE_RETRY:${normalizedId}`);
  }

  return {
    transactionId: updated.transactionId,
    operationKey,
    previousRetryCount: current.retryCount,
    retryCount: updated.retryCount,
    paymentOutcome: simulatedOutcome,
    transaction: toTransactionDto(updated),
  };
}
