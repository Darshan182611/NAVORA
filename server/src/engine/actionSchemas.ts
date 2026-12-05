import { z } from 'zod';
import { WorkflowType } from '../models/WorkflowRun.model';

export const searchProductsParamsSchema = z
  .object({
    category: z.string().min(1).max(50).optional(),
    maxPriceInr: z.number().positive().max(1000000).optional(),
    minPriceInr: z.number().nonnegative().max(1000000).optional(),
    brand: z.string().min(1).max(50).optional(),
    sortBy: z.enum(['price_asc', 'price_desc', 'battery_desc', 'camera_desc']).optional(),
    limit: z.number().int().min(1).max(50).default(10),
    page: z.number().int().min(1).max(100).default(1),
  })
  .strict();

export const getProductDetailsParamsSchema = z
  .object({
    productId: z.string().min(1).max(64),
  })
  .strict();

export const compareProductsParamsSchema = z
  .object({
    category: z.string().min(1).max(50).default('smartphone'),
    maxPriceInr: z.number().positive().max(1000000).optional(),
    count: z.number().int().min(2).max(5).default(3),
    criteria: z
      .array(z.enum(['price', 'battery', 'camera', 'display', 'storage']))
      .min(1)
      .max(5),
  })
  .strict();

export const listTransactionsParamsSchema = z
  .object({
    status: z.enum(['SUCCESS', 'FAILED', 'RETRYING']).optional(),
    relativeDate: z.enum(['TODAY', 'YESTERDAY', 'LAST_7_DAYS']).optional(),
    limit: z.number().int().min(1).max(50).default(20),
    page: z.number().int().min(1).max(100).default(1),
  })
  .strict();

export const getTransactionDetailsParamsSchema = z
  .object({
    transactionId: z.string().regex(/^TXN-\d+$/i, 'Must match TXN-<digits>'),
  })
  .strict();

export const analyzeFailureReasonsParamsSchema = z
  .object({
    relativeDate: z.enum(['TODAY', 'YESTERDAY', 'LAST_7_DAYS']).default('TODAY'),
    topN: z.number().int().min(1).max(10).default(3),
  })
  .strict();

export const retryPaymentSimulatedParamsSchema = z
  .object({
    transactionId: z.string().regex(/^TXN-\d+$/i, 'Must match TXN-<digits>'),
  })
  .strict();

export const actionStepInputSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('search_products'), parameters: searchProductsParamsSchema }).strict(),
  z
    .object({
      action: z.literal('get_product_details'),
      parameters: getProductDetailsParamsSchema,
    })
    .strict(),
  z
    .object({ action: z.literal('compare_products'), parameters: compareProductsParamsSchema })
    .strict(),
  z
    .object({ action: z.literal('list_transactions'), parameters: listTransactionsParamsSchema })
    .strict(),
  z
    .object({
      action: z.literal('get_transaction_details'),
      parameters: getTransactionDetailsParamsSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal('analyze_failure_reasons'),
      parameters: analyzeFailureReasonsParamsSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal('retry_payment_simulated'),
      parameters: retryPaymentSimulatedParamsSchema,
    })
    .strict(),
]);

export type AllowedActionName = z.infer<typeof actionStepInputSchema>['action'];

export const WORKFLOW_ALLOWED_ACTIONS: Record<WorkflowType, readonly AllowedActionName[]> = {
  PRODUCT_COMPARISON: ['search_products', 'get_product_details', 'compare_products'],
  PAYMENT_INVESTIGATION: ['list_transactions', 'get_transaction_details', 'analyze_failure_reasons'],
  PAYMENT_RETRY: ['get_transaction_details', 'retry_payment_simulated'],
  UNSUPPORTED: [],
} as const;

export function isActionConsistentWithWorkflowType(
  workflowType: WorkflowType,
  actions: readonly string[],
): boolean {
  if (workflowType === 'UNSUPPORTED' || actions.length === 0) {
    return false;
  }

  const allowed = WORKFLOW_ALLOWED_ACTIONS[workflowType];
  if (!actions.every((a) => (allowed as readonly string[]).includes(a))) {
    return false;
  }

  if (workflowType === 'PAYMENT_RETRY') {
    return actions.includes('retry_payment_simulated');
  }

  return true;
}
