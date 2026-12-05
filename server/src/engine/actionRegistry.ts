import { ZodSchema } from 'zod';
import { Permission } from '../config/permissions';
import { ProductModel } from '../models/Product.model';
import { TransactionModel } from '../models/Transaction.model';
import {
  compareProducts,
  getProductDetails,
  searchProducts,
} from '../modules/products/products.service';
import {
  analyzeFailureReasons,
  executeSimulatedRetry,
  getTransactionDetails,
  listTransactions,
  reconcileSimulatedRetry,
  SimulatedRetryResult,
} from '../modules/transactions/transactions.service';
import {
  AllowedActionName,
  analyzeFailureReasonsParamsSchema,
  compareProductsParamsSchema,
  getProductDetailsParamsSchema,
  getTransactionDetailsParamsSchema,
  listTransactionsParamsSchema,
  retryPaymentSimulatedParamsSchema,
  searchProductsParamsSchema,
} from './actionSchemas';

export type ActionRiskLevel = 'READ_ONLY' | 'PROTECTED_WRITE';

export interface RetryPolicy {
  retryable: boolean;
  maxAttempts: number;
}

export interface ActionExecutionContext {
  workflowId: string;
  stepId: string;
  userId: string;
  operationKey: string;
}

export interface ActionVerificationResult {
  verified: boolean;
  reason?: string;
}

export interface ActionDefinition<TInput = Record<string, unknown>, TOutput = unknown> {
  name: AllowedActionName;
  inputSchema: ZodSchema<TInput>;
  requiredPermission: Permission;
  riskLevel: ActionRiskLevel;
  requiresApproval: boolean;
  retryPolicy: RetryPolicy;
  execute: (ctx: ActionExecutionContext, input: TInput) => Promise<TOutput>;
  verify: (ctx: ActionExecutionContext, input: TInput, output: TOutput) => Promise<ActionVerificationResult>;
  reconcile?: (ctx: ActionExecutionContext, input: TInput) => Promise<TOutput | null>;
}

const ACTION_DEFINITIONS: Record<AllowedActionName, ActionDefinition<any, any>> = {
  search_products: {
    name: 'search_products',
    inputSchema: searchProductsParamsSchema,
    requiredPermission: 'products:read',
    riskLevel: 'READ_ONLY',
    requiresApproval: false,
    retryPolicy: { retryable: true, maxAttempts: 2 },
    execute: async (_ctx, input) => searchProducts(input),
    verify: async (_ctx, _input, output) => ({
      verified: Boolean(output && Array.isArray(output.products)),
      reason: output && Array.isArray(output.products) ? undefined : 'Invalid search output',
    }),
  },

  get_product_details: {
    name: 'get_product_details',
    inputSchema: getProductDetailsParamsSchema,
    requiredPermission: 'products:read',
    riskLevel: 'READ_ONLY',
    requiresApproval: false,
    retryPolicy: { retryable: true, maxAttempts: 2 },
    execute: async (_ctx, input) => {
      const product = await getProductDetails(input.productId);
      if (!product) {
        throw new Error(`PRODUCT_NOT_FOUND:${input.productId}`);
      }
      return { product };
    },
    verify: async (_ctx, _input, output) => {
      if (!output?.product?.id) {
        return { verified: false, reason: 'Missing product in output' };
      }
      const exists = await ProductModel.exists({ _id: output.product.id });
      return { verified: Boolean(exists), reason: exists ? undefined : 'Product not found in DB' };
    },
  },

  compare_products: {
    name: 'compare_products',
    inputSchema: compareProductsParamsSchema,
    requiredPermission: 'products:compare',
    riskLevel: 'READ_ONLY',
    requiresApproval: false,
    retryPolicy: { retryable: true, maxAttempts: 2 },
    execute: async (_ctx, input) => compareProducts(input),
    verify: async (_ctx, input, output) => {
      if (!output || !Array.isArray(output.products)) {
        return { verified: false, reason: 'Invalid comparison output' };
      }
      if (input.maxPriceInr !== undefined) {
        const exceeds = output.products.some((p: { price: number }) => p.price > input.maxPriceInr);
        if (exceeds) {
          return { verified: false, reason: 'Comparison returned product exceeding maxPriceInr' };
        }
      }
      return { verified: true };
    },
  },

  list_transactions: {
    name: 'list_transactions',
    inputSchema: listTransactionsParamsSchema,
    requiredPermission: 'transactions:read',
    riskLevel: 'READ_ONLY',
    requiresApproval: false,
    retryPolicy: { retryable: true, maxAttempts: 2 },
    execute: async (_ctx, input) => listTransactions(input),
    verify: async (_ctx, _input, output) => ({
      verified: Boolean(output && Array.isArray(output.transactions)),
      reason: output && Array.isArray(output.transactions) ? undefined : 'Invalid transaction list output',
    }),
  },

  get_transaction_details: {
    name: 'get_transaction_details',
    inputSchema: getTransactionDetailsParamsSchema,
    requiredPermission: 'transactions:read',
    riskLevel: 'READ_ONLY',
    requiresApproval: false,
    retryPolicy: { retryable: true, maxAttempts: 2 },
    execute: async (_ctx, input) => {
      const transaction = await getTransactionDetails(input.transactionId);
      if (!transaction) {
        throw new Error(`TRANSACTION_NOT_FOUND:${input.transactionId}`);
      }
      return { transaction };
    },
    verify: async (_ctx, input, output) => {
      const txn = await TransactionModel.findOne({
        transactionId: input.transactionId.trim().toUpperCase(),
      }).lean();
      if (!txn || output?.transaction?.transactionId !== txn.transactionId) {
        return { verified: false, reason: 'Transaction verification mismatch' };
      }
      return { verified: true };
    },
  },

  analyze_failure_reasons: {
    name: 'analyze_failure_reasons',
    inputSchema: analyzeFailureReasonsParamsSchema,
    requiredPermission: 'transactions:read',
    riskLevel: 'READ_ONLY',
    requiresApproval: false,
    retryPolicy: { retryable: true, maxAttempts: 2 },
    execute: async (_ctx, input) => analyzeFailureReasons(input),
    verify: async (_ctx, _input, output) => ({
      verified: Boolean(output && Array.isArray(output.topReasons)),
      reason: output && Array.isArray(output.topReasons) ? undefined : 'Invalid failure analysis output',
    }),
  },

  retry_payment_simulated: {
    name: 'retry_payment_simulated',
    inputSchema: retryPaymentSimulatedParamsSchema,
    requiredPermission: 'payments:retry:request',
    riskLevel: 'PROTECTED_WRITE',
    requiresApproval: true,
    retryPolicy: { retryable: false, maxAttempts: 1 },
    reconcile: async (ctx, input) => reconcileSimulatedRetry(input.transactionId, ctx.operationKey),
    execute: async (ctx, input) => executeSimulatedRetry(input.transactionId, ctx.operationKey),
    verify: async (ctx, input, output: SimulatedRetryResult) => {
      if (!output || typeof output.previousRetryCount !== 'number') {
        return { verified: false, reason: 'Missing retry execution output' };
      }

      const persisted = await TransactionModel.findOne({
        transactionId: input.transactionId.trim().toUpperCase(),
      }).lean();

      if (!persisted) {
        return { verified: false, reason: 'Transaction not found during verification' };
      }
      if (!persisted.processedOperationKeys.includes(ctx.operationKey)) {
        return { verified: false, reason: 'Operation key not recorded on transaction' };
      }
      if (persisted.retryCount !== output.previousRetryCount + 1) {
        return {
          verified: false,
          reason: `Expected retryCount ${output.previousRetryCount + 1}, got ${persisted.retryCount}`,
        };
      }
      if (
        persisted.status !== output.paymentOutcome ||
        persisted.lastAttemptOutcome !== output.paymentOutcome
      ) {
        return {
          verified: false,
          reason: 'Persisted transaction status does not match simulated payment outcome',
        };
      }

      return { verified: true };
    },
  },
};

export function getActionDefinition(actionName: string): ActionDefinition | null {
  if (!Object.prototype.hasOwnProperty.call(ACTION_DEFINITIONS, actionName)) {
    return null;
  }
  return ACTION_DEFINITIONS[actionName as AllowedActionName];
}

export function listAllowedActionNames(): AllowedActionName[] {
  return Object.keys(ACTION_DEFINITIONS) as AllowedActionName[];
}
