import { getActionDefinition, listAllowedActionNames } from '../../src/engine/actionRegistry';
import {
  actionStepInputSchema,
  isActionConsistentWithWorkflowType,
} from '../../src/engine/actionSchemas';
import {
  ALLOWED_TRANSITIONS,
  canTransition,
  isTerminalStatus,
} from '../../src/engine/workflowStateMachine';
import { resolveIstDateInterval } from '../../src/utils/dateRange';

describe('M4 Unit: Action Registry, Schemas, State Machine & DateRange', () => {
  it('1. Action Registry contains exactly the 7 allowlisted actions and rejects unknown actions', () => {
    const names = listAllowedActionNames();
    expect(names).toHaveLength(7);
    expect(names).toEqual(
      expect.arrayContaining([
        'search_products',
        'get_product_details',
        'compare_products',
        'list_transactions',
        'get_transaction_details',
        'analyze_failure_reasons',
        'retry_payment_simulated',
      ]),
    );

    expect(getActionDefinition('compare_products')).not.toBeNull();
    expect(getActionDefinition('retry_payment_simulated')?.requiresApproval).toBe(true);
    expect(getActionDefinition('execute_arbitrary_js')).toBeNull();
    expect(getActionDefinition('__proto__')).toBeNull();
  });

  it('2. Strict Zod schemas reject unknown actions and unexpected parameters', () => {
    const valid = actionStepInputSchema.safeParse({
      action: 'compare_products',
      parameters: {
        category: 'smartphone',
        maxPriceInr: 30000,
        count: 3,
        criteria: ['price', 'battery', 'camera'],
      },
    });
    expect(valid.success).toBe(true);

    const extraField = actionStepInputSchema.safeParse({
      action: 'retry_payment_simulated',
      parameters: {
        transactionId: 'TXN-1042',
        simulatedRetryOutcome: 'SUCCESS',
      },
    });
    expect(extraField.success).toBe(false);

    const badTxn = actionStepInputSchema.safeParse({
      action: 'retry_payment_simulated',
      parameters: { transactionId: 'INVALID-123' },
    });
    expect(badTxn.success).toBe(false);
  });

  it('3. WorkflowType / action consistency validator rejects mismatched sequences', () => {
    expect(isActionConsistentWithWorkflowType('PRODUCT_COMPARISON', ['compare_products'])).toBe(true);
    expect(isActionConsistentWithWorkflowType('PAYMENT_INVESTIGATION', ['analyze_failure_reasons'])).toBe(
      true,
    );
    expect(isActionConsistentWithWorkflowType('PAYMENT_RETRY', ['retry_payment_simulated'])).toBe(
      true,
    );

    expect(isActionConsistentWithWorkflowType('PRODUCT_COMPARISON', ['retry_payment_simulated'])).toBe(
      false,
    );
    expect(isActionConsistentWithWorkflowType('PAYMENT_RETRY', ['get_transaction_details'])).toBe(
      false,
    );
    expect(isActionConsistentWithWorkflowType('UNSUPPORTED', ['search_products'])).toBe(false);
  });

  it('4. State machine enforces ALLOWED_TRANSITIONS and terminal-state immutability', () => {
    expect(canTransition('PENDING', 'VALIDATING')).toBe(true);
    expect(canTransition('VALIDATING', 'AWAITING_APPROVAL')).toBe(true);
    expect(canTransition('AWAITING_APPROVAL', 'RUNNING')).toBe(true);
    expect(canTransition('RUNNING', 'VERIFYING')).toBe(true);
    expect(canTransition('RUNNING', 'RECOVERING')).toBe(true);
    expect(canTransition('RECOVERING', 'RUNNING')).toBe(true);
    expect(canTransition('VERIFYING', 'COMPLETED')).toBe(true);

    // Invalid shortcuts
    expect(canTransition('PENDING', 'RUNNING')).toBe(false);
    expect(canTransition('PENDING', 'COMPLETED')).toBe(false);
    expect(canTransition('AWAITING_APPROVAL', 'COMPLETED')).toBe(false);

    // Terminal states have zero outgoing transitions
    expect(isTerminalStatus('COMPLETED')).toBe(true);
    expect(isTerminalStatus('FAILED')).toBe(true);
    expect(isTerminalStatus('CANCELLED')).toBe(true);
    expect(ALLOWED_TRANSITIONS.COMPLETED).toEqual([]);
    expect(ALLOWED_TRANSITIONS.FAILED).toEqual([]);
    expect(ALLOWED_TRANSITIONS.CANCELLED).toEqual([]);
  });

  it('5. resolveIstDateInterval computes exact half-open [start, end) UTC intervals from IST', () => {
    // 2026-12-05T19:00:00Z is 2026-12-06 00:30 IST
    const ref = new Date('2026-12-05T19:00:00.000Z');
    const today = resolveIstDateInterval('TODAY', ref);
    // 2026-12-06 00:00 IST = 2026-12-05T18:30:00.000Z
    expect(today.start.toISOString()).toBe('2026-12-05T18:30:00.000Z');
    expect(today.end.toISOString()).toBe('2026-12-06T18:30:00.000Z');

    const yesterday = resolveIstDateInterval('YESTERDAY', ref);
    expect(yesterday.end.getTime()).toBe(today.start.getTime());
    expect(yesterday.end.getTime() - yesterday.start.getTime()).toBe(24 * 60 * 60 * 1000);
  });
});
