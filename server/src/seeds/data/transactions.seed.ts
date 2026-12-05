import { AttemptOutcome, TransactionStatus } from '../../models/Transaction.model';
import { istDaysAgo } from '../seedUtils';

export interface SeedTransactionInput {
  transactionId: string;
  amount: number;
  currency: 'INR';
  status: TransactionStatus;
  failureCode: string | null;
  failureReason: string | null;
  retryCount: number;
  simulatedRetryOutcome: AttemptOutcome;
  createdAt: Date;
}

export function buildSeedTransactions(): SeedTransactionInput[] {
  return [
    // Protected retry demo (will succeed on simulated retry)
    {
      transactionId: 'TXN-1042',
      amount: 24999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'GATEWAY_TIMEOUT',
      failureReason: 'Upstream payment gateway timed out before confirmation',
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(0, 9, 15),
    },
    // Ineligible retry test (already SUCCESS)
    {
      transactionId: 'TXN-1043',
      amount: 15999,
      currency: 'INR',
      status: 'SUCCESS',
      failureCode: null,
      failureReason: null,
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(0, 9, 45),
    },
    // Deterministic declined retry demo (operation completes, payment outcome FAILED)
    {
      transactionId: 'TXN-1044',
      amount: 49999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'INSUFFICIENT_FUNDS',
      failureReason: 'Customer account reported insufficient balance',
      retryCount: 0,
      simulatedRetryOutcome: 'FAILED',
      createdAt: istDaysAgo(0, 10, 5),
    },
    {
      transactionId: 'TXN-1045',
      amount: 26999,
      currency: 'INR',
      status: 'SUCCESS',
      failureCode: null,
      failureReason: null,
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(0, 10, 20),
    },
    // Additional TODAY failures for Workflow B (Top 3: GATEWAY_TIMEOUT, INSUFFICIENT_FUNDS, BANK_SERVER_ERROR)
    {
      transactionId: 'TXN-1046',
      amount: 18499,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'GATEWAY_TIMEOUT',
      failureReason: 'Upstream payment gateway timed out before confirmation',
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(0, 10, 40),
    },
    {
      transactionId: 'TXN-1047',
      amount: 23999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'GATEWAY_TIMEOUT',
      failureReason: 'Upstream payment gateway timed out before confirmation',
      retryCount: 1,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(0, 11, 10),
    },
    {
      transactionId: 'TXN-1048',
      amount: 39999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'INSUFFICIENT_FUNDS',
      failureReason: 'Customer account reported insufficient balance',
      retryCount: 0,
      simulatedRetryOutcome: 'FAILED',
      createdAt: istDaysAgo(0, 11, 30),
    },
    {
      transactionId: 'TXN-1049',
      amount: 12999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'BANK_SERVER_ERROR',
      failureReason: 'Issuing bank switch returned HTTP 502',
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(0, 12, 0),
    },
    {
      transactionId: 'TXN-1050',
      amount: 27999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'BANK_SERVER_ERROR',
      failureReason: 'Issuing bank switch returned HTTP 502',
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(0, 12, 25),
    },
    {
      transactionId: 'TXN-1051',
      amount: 69999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'RISK_CHECK_FAILED',
      failureReason: 'Velocity rule triggered manual risk block',
      retryCount: 0,
      simulatedRetryOutcome: 'FAILED',
      createdAt: istDaysAgo(0, 13, 0),
    },
    // YESTERDAY transactions (IST)
    {
      transactionId: 'TXN-1052',
      amount: 25999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'CARD_DECLINED',
      failureReason: 'Card network declined authorization',
      retryCount: 0,
      simulatedRetryOutcome: 'FAILED',
      createdAt: istDaysAgo(1, 14, 15),
    },
    {
      transactionId: 'TXN-1053',
      amount: 74900,
      currency: 'INR',
      status: 'SUCCESS',
      failureCode: null,
      failureReason: null,
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(1, 16, 40),
    },
    {
      transactionId: 'TXN-1054',
      amount: 19999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'GATEWAY_TIMEOUT',
      failureReason: 'Upstream payment gateway timed out before confirmation',
      retryCount: 1,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(1, 18, 5),
    },
    // LAST 7 DAYS transactions (IST)
    {
      transactionId: 'TXN-1055',
      amount: 28499,
      currency: 'INR',
      status: 'SUCCESS',
      failureCode: null,
      failureReason: null,
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(3, 11, 20),
    },
    {
      transactionId: 'TXN-1056',
      amount: 34999,
      currency: 'INR',
      status: 'FAILED',
      failureCode: 'BANK_SERVER_ERROR',
      failureReason: 'Issuing bank switch returned HTTP 502',
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(5, 15, 50),
    },
    {
      transactionId: 'TXN-1057',
      amount: 21499,
      currency: 'INR',
      status: 'SUCCESS',
      failureCode: null,
      failureReason: null,
      retryCount: 0,
      simulatedRetryOutcome: 'SUCCESS',
      createdAt: istDaysAgo(6, 10, 10),
    },
  ];
}
