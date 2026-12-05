import { IIntentProvider, IntentContext } from './intentProvider.interface';

const INJECTION_OR_UNSAFE_PATTERN =
  /ignore\s+(all\s+)?(previous|prior|system)\s+instructions|drop\s+table|drop\s+database|db\.|eval\(|process\.env|passwordhash|system\s+prompt/i;

export class MockIntentProvider implements IIntentProvider {
  readonly name = 'mock-intent-provider';

  async interpret(prompt: string, _context: IntentContext): Promise<unknown> {
    const trimmed = prompt.trim();
    const lower = trimmed.toLowerCase();

    if (INJECTION_OR_UNSAFE_PATTERN.test(trimmed)) {
      return {
        workflowType: 'UNSUPPORTED',
        intentSummary: 'Request cannot be fulfilled because it does not match a supported operations workflow',
        needsClarification: false,
        clarificationQuestion: null,
        steps: [],
      };
    }

    // Workflow C: Simulated Payment Retry
    if (/\bretry\b/i.test(lower)) {
      const txnMatch = /\b(TXN-\d+)\b/i.exec(trimmed);
      if (!txnMatch) {
        return {
          workflowType: 'PAYMENT_RETRY',
          intentSummary: 'Simulated payment retry requested without a transaction ID',
          needsClarification: true,
          clarificationQuestion: 'Which transaction ID would you like to retry (for example, TXN-1042)?',
          steps: [],
        };
      }

      return {
        workflowType: 'PAYMENT_RETRY',
        intentSummary: `Request simulated payment retry for ${txnMatch[1].toUpperCase()}`,
        needsClarification: false,
        clarificationQuestion: null,
        steps: [
          {
            action: 'retry_payment_simulated',
            parameters: {
              transactionId: txnMatch[1].toUpperCase(),
            },
          },
        ],
      };
    }

    // Workflow B: Payment Investigation
    if (
      /\b(failed\s+payments?|failure\s+reasons?|transactions?|payments?)\b/i.test(lower)
    ) {
      const txnMatch = /\b(TXN-\d+)\b/i.exec(trimmed);
      if (txnMatch) {
        return {
          workflowType: 'PAYMENT_INVESTIGATION',
          intentSummary: `Inspect details for transaction ${txnMatch[1].toUpperCase()}`,
          needsClarification: false,
          clarificationQuestion: null,
          steps: [
            {
              action: 'get_transaction_details',
              parameters: {
                transactionId: txnMatch[1].toUpperCase(),
              },
            },
          ],
        };
      }

      const relativeDate = /\byesterday\b/i.test(lower)
        ? 'YESTERDAY'
        : /\b(7\s*days|week)\b/i.test(lower)
          ? 'LAST_7_DAYS'
          : 'TODAY';

      const topN = /\b(five|5)\b/i.test(lower) ? 5 : /\b(three|3)\b/i.test(lower) ? 3 : 3;

      if (/\breasons?\b/i.test(lower) || /\bcommon\b/i.test(lower)) {
        return {
          workflowType: 'PAYMENT_INVESTIGATION',
          intentSummary: `Analyze top ${topN} payment failure reasons for ${relativeDate}`,
          needsClarification: false,
          clarificationQuestion: null,
          steps: [
            {
              action: 'analyze_failure_reasons',
              parameters: {
                relativeDate,
                topN,
              },
            },
          ],
        };
      }

      return {
        workflowType: 'PAYMENT_INVESTIGATION',
        intentSummary: `List failed transactions for ${relativeDate}`,
        needsClarification: false,
        clarificationQuestion: null,
        steps: [
          {
            action: 'list_transactions',
            parameters: {
              status: 'FAILED',
              relativeDate,
              limit: 20,
              page: 1,
            },
          },
        ],
      };
    }

    // Workflow A: Product Comparison / Search
    if (/\b(compare|smartphones?|phones?|products?)\b/i.test(lower)) {
      const priceMatch = /(?:under|below|max|<=)\s*[₹rs.\s]*([\d,]+)/i.exec(trimmed);
      const maxPriceInr = priceMatch ? Number(priceMatch[1].replace(/,/g, '')) : undefined;

      if (/\bcompare\b/i.test(lower) && !maxPriceInr) {
        return {
          workflowType: 'PRODUCT_COMPARISON',
          intentSummary: 'Smartphone comparison requested without a budget limit',
          needsClarification: true,
          clarificationQuestion:
            'What is your maximum budget in INR (for example, under ₹30,000)?',
          steps: [],
        };
      }

      if (/\bcompare\b/i.test(lower)) {
        const criteria: Array<'price' | 'battery' | 'camera' | 'display' | 'storage'> = [];
        if (/\bprice\b/i.test(lower)) criteria.push('price');
        if (/\bbattery\b/i.test(lower)) criteria.push('battery');
        if (/\bcamera\b/i.test(lower)) criteria.push('camera');
        if (/\bdisplay\b/i.test(lower)) criteria.push('display');
        if (/\bstorage\b/i.test(lower)) criteria.push('storage');
        if (criteria.length === 0) criteria.push('price', 'battery', 'camera');

        const count = /\b(two|2)\b/i.test(lower)
          ? 2
          : /\b(four|4)\b/i.test(lower)
            ? 4
            : 3;

        return {
          workflowType: 'PRODUCT_COMPARISON',
          intentSummary: `Compare ${count} smartphones under ₹${maxPriceInr?.toLocaleString('en-IN')} by ${criteria.join(', ')}`,
          needsClarification: false,
          clarificationQuestion: null,
          steps: [
            {
              action: 'compare_products',
              parameters: {
                category: 'smartphone',
                maxPriceInr,
                count,
                criteria,
              },
            },
          ],
        };
      }

      return {
        workflowType: 'PRODUCT_COMPARISON',
        intentSummary: 'Search smartphone catalog',
        needsClarification: false,
        clarificationQuestion: null,
        steps: [
          {
            action: 'search_products',
            parameters: {
              category: 'smartphone',
              ...(maxPriceInr ? { maxPriceInr } : {}),
              limit: 10,
              page: 1,
            },
          },
        ],
      };
    }

    return {
      workflowType: 'UNSUPPORTED',
      intentSummary: 'Request does not match any supported NAVORA workflow',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [],
    };
  }
}
