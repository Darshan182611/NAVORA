import { ActionDefinition, ActionExecutionContext, ActionVerificationResult } from './actionRegistry';

export async function verifyStepResult(
  actionDef: ActionDefinition,
  ctx: ActionExecutionContext,
  input: Record<string, unknown>,
  output: unknown,
): Promise<ActionVerificationResult> {
  try {
    return await actionDef.verify(ctx, input, output);
  } catch (error) {
    return {
      verified: false,
      reason: error instanceof Error ? error.message : 'Verification threw unexpected error',
    };
  }
}
