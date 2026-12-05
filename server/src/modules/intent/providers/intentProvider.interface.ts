import { AllowedActionName } from '../../../engine/actionSchemas';

/**
 * Minimal, strictly typed context passed to AI intent providers.
 * Never includes auth tokens, cookies, API keys, PII, Mongoose models, or DB records.
 */
export interface IntentContext {
  currency: 'INR';
  timezone: 'Asia/Kolkata';
  currentDateIst: string;
  allowedActions: readonly AllowedActionName[];
}

export class IntentProviderError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code:
      | 'AI_TIMEOUT'
      | 'AI_RATE_LIMITED'
      | 'AI_INVALID_OUTPUT'
      | 'AI_UNAVAILABLE',
    message: string,
  ) {
    super(message);
    this.name = 'IntentProviderError';
  }
}

export interface IIntentProvider {
  readonly name: string;
  interpret(prompt: string, context: IntentContext): Promise<unknown>;
}
