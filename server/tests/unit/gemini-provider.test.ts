process.env.AI_PROVIDER = 'mock';
process.env.NODE_ENV = 'test';
process.env.PORT = '4004';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/navora-test';
process.env.CORS_ORIGIN = 'http://localhost:5173';
process.env.JWT_SECRET = 'test_jwt_secret_at_least_32_characters_long';

import { aiIntentOutputSchema } from '../../src/modules/intent/intent.schema';
import {
  buildIntentContext,
  getDefaultIntentProvider,
} from '../../src/modules/intent/intent.service';
import {
  GeminiClientLike,
  GeminiIntentProvider,
} from '../../src/modules/intent/providers/geminiIntent.provider';
import { IntentProviderError } from '../../src/modules/intent/providers/intentProvider.interface';
import { MockIntentProvider } from '../../src/modules/intent/providers/mockIntent.provider';

describe('GeminiIntentProvider & Provider Selection', () => {
  const ctx = buildIntentContext();

  it('1. Parses valid structured JSON from Gemini and passes Zod schema', async () => {
    const fakeClient: GeminiClientLike = {
      models: {
        generateContent: async () => ({
          text: JSON.stringify({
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
          }),
        }),
      },
    };

    const provider = new GeminiIntentProvider(() => fakeClient, 'fake-key', 'gemini-2.5-flash');
    const raw = await provider.interpret('Compare three smartphones under ₹30,000', ctx);
    const parsed = aiIntentOutputSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
  });

  it('2. Rejects invalid JSON responses with 502 AI_INVALID_OUTPUT', async () => {
    const fakeClient: GeminiClientLike = {
      models: {
        generateContent: async () => ({ text: '{not-valid-json' }),
      },
    };
    const provider = new GeminiIntentProvider(() => fakeClient, 'fake-key');
    await expect(provider.interpret('Compare phones', ctx)).rejects.toMatchObject({
      statusCode: 502,
      code: 'AI_INVALID_OUTPUT',
    });
  });

  it('3. Fails strict Zod validation when Gemini returns unknown action or extra fields', () => {
    const bad = aiIntentOutputSchema.safeParse({
      workflowType: 'PRODUCT_COMPARISON',
      intentSummary: 'Test',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [{ action: 'drop_database', parameters: {} }],
    });
    expect(bad.success).toBe(false);
  });

  it('4. Maps Gemini 401/403 authentication errors to 503 AI_UNAVAILABLE', async () => {
    const fakeClient: GeminiClientLike = {
      models: {
        generateContent: async () => {
          const err = new Error('API key not valid') as Error & { status?: number };
          err.status = 403;
          throw err;
        },
      },
    };
    const provider = new GeminiIntentProvider(() => fakeClient, 'bad-key');
    await expect(provider.interpret('Compare phones', ctx)).rejects.toMatchObject({
      statusCode: 503,
      code: 'AI_UNAVAILABLE',
      message: 'Gemini AI authentication failed',
    });
  });

  it('5. Maps Gemini 429 quota/rate-limit errors to 429 AI_RATE_LIMITED', async () => {
    const fakeClient: GeminiClientLike = {
      models: {
        generateContent: async () => {
          const err = new Error('RESOURCE_EXHAUSTED') as Error & { status?: number };
          err.status = 429;
          throw err;
        },
      },
    };
    const provider = new GeminiIntentProvider(() => fakeClient, 'fake-key');
    await expect(provider.interpret('Compare phones', ctx)).rejects.toMatchObject({
      statusCode: 429,
      code: 'AI_RATE_LIMITED',
    });
  });

  it('6. Rejects missing API key with 503 AI_UNAVAILABLE without falling back to mock', async () => {
    const provider = new GeminiIntentProvider(undefined, '');
    await expect(provider.interpret('Compare phones', ctx)).rejects.toBeInstanceOf(
      IntentProviderError,
    );
    await expect(provider.interpret('Compare phones', ctx)).rejects.toMatchObject({
      statusCode: 503,
      code: 'AI_UNAVAILABLE',
    });
  });

  it('7. MockIntentProvider works without API key and getDefaultIntentProvider honors AI_PROVIDER=mock', async () => {
    const defaultProvider = getDefaultIntentProvider();
    expect(defaultProvider).toBeInstanceOf(MockIntentProvider);
    const out = await defaultProvider.interpret(
      'Compare three smartphones under ₹30,000 based on price, battery and camera.',
      ctx,
    );
    expect(aiIntentOutputSchema.safeParse(out).success).toBe(true);
  });

  it('8. Rejects compare_products when unsupported fields like sortBy or status are present', () => {
    const invalid = aiIntentOutputSchema.safeParse({
      workflowType: 'PRODUCT_COMPARISON',
      intentSummary: 'Compare smartphones',
      needsClarification: false,
      clarificationQuestion: null,
      steps: [
        {
          action: 'compare_products',
          parameters: {
            category: 'smartphone',
            maxPriceInr: 30000,
            sortBy: 'price',
            status: 'active',
          },
        },
      ],
    });
    expect(invalid.success).toBe(false);
  });
});
