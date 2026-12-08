process.env.NODE_ENV = 'test';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/navora-unit';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_characters_long';
process.env.AI_PROVIDER = 'mock';

import { envSchema } from '../../src/config/env';
import { aiIntentOutputSchema, interpretPromptSchema } from '../../src/modules/intent/intent.schema';

describe('M5 Unit: Intent Schemas & Fail-Fast Env Validation', () => {
  it('1. Accepts valid Workflow A, B, C proposals', () => {
    const wfA = aiIntentOutputSchema.safeParse({
      workflowType: 'PRODUCT_COMPARISON',
      intentSummary: 'Compare 3 smartphones under ₹30,000',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [
        {
          action: 'compare_products',
          parameters: {
            category: 'smartphone',
            maxPriceInr: 30000,
            count: 3,
            criteria: ['price', 'battery', 'camera'],
          },
        },
      ],
    });
    expect(wfA.success).toBe(true);

    const wfC = aiIntentOutputSchema.safeParse({
      workflowType: 'PAYMENT_RETRY',
      intentSummary: 'Retry TXN-1042',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1042' } }],
    });
    expect(wfC.success).toBe(true);
  });

  it('2. Rejects UNSUPPORTED or needsClarification responses that include executable steps', () => {
    const unsupportedWithSteps = aiIntentOutputSchema.safeParse({
      workflowType: 'UNSUPPORTED',
      intentSummary: 'Unsupported',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [{ action: 'search_products', parameters: {} }],
    });
    expect(unsupportedWithSteps.success).toBe(false);

    const clarifyWithSteps = aiIntentOutputSchema.safeParse({
      workflowType: 'PRODUCT_COMPARISON',
      intentSummary: 'Clarify',
      needsClarification: true,
      clarificationQuestion: 'What budget?',
      steps: [{ action: 'search_products', parameters: {} }],
    });
    expect(clarifyWithSteps.success).toBe(false);

    const validUnsupported = aiIntentOutputSchema.safeParse({
      workflowType: 'UNSUPPORTED',
      intentSummary: 'Unsupported request',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [],
    });
    expect(validUnsupported.success).toBe(true);
  });

  it('3. Rejects unknown actions, extra parameters, and workflowType/action mismatches', () => {
    const unknownAction = aiIntentOutputSchema.safeParse({
      workflowType: 'PRODUCT_COMPARISON',
      intentSummary: 'Hack',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [{ action: 'run_arbitrary_sql', parameters: { query: 'SELECT *' } }],
    });
    expect(unknownAction.success).toBe(false);

    const extraParam = aiIntentOutputSchema.safeParse({
      workflowType: 'PAYMENT_RETRY',
      intentSummary: 'Retry',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [
        {
          action: 'retry_payment_simulated',
          parameters: { transactionId: 'TXN-1042', forceSuccess: true },
        },
      ],
    });
    expect(extraParam.success).toBe(false);

    const mismatch = aiIntentOutputSchema.safeParse({
      workflowType: 'PRODUCT_COMPARISON',
      intentSummary: 'Mismatch',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [{ action: 'retry_payment_simulated', parameters: { transactionId: 'TXN-1042' } }],
    });
    expect(mismatch.success).toBe(false);
  });

  it('4. Validates prompt bounds', () => {
    expect(interpretPromptSchema.safeParse({ prompt: 'hi' }).success).toBe(false);
    expect(interpretPromptSchema.safeParse({ prompt: 'Compare 3 phones under 30000' }).success).toBe(true);
  });

  it('5. Fails fast when AI_PROVIDER=gemini and GEMINI_API_KEY is missing', () => {
    const missingKey = envSchema.safeParse({
      NODE_ENV: 'production',
      PORT: '4000',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/navora',
      CORS_ORIGIN: 'https://navora.example.com',
      JWT_SECRET: 'production_secret_with_at_least_32_characters',
      AI_PROVIDER: 'gemini',
    });
    expect(missingKey.success).toBe(false);

    const withKey = envSchema.safeParse({
      NODE_ENV: 'production',
      PORT: '4000',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/navora',
      CORS_ORIGIN: 'https://navora.example.com',
      JWT_SECRET: 'production_secret_with_at_least_32_characters',
      AI_PROVIDER: 'gemini',
      GEMINI_API_KEY: 'test-gemini-key',
    });
    expect(withKey.success).toBe(true);
  });
});
