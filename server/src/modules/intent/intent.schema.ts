import { z } from 'zod';
import {
  actionStepInputSchema,
  isActionConsistentWithWorkflowType,
} from '../../engine/actionSchemas';

export const interpretPromptSchema = z
  .object({
    prompt: z
      .string()
      .trim()
      .min(3, 'Prompt must be at least 3 characters')
      .max(500, 'Prompt must not exceed 500 characters'),
  })
  .strict();

export type InterpretPromptInput = z.infer<typeof interpretPromptSchema>;

export const aiIntentOutputSchema = z
  .object({
    workflowType: z.enum([
      'PRODUCT_COMPARISON',
      'PAYMENT_INVESTIGATION',
      'PAYMENT_RETRY',
      'UNSUPPORTED',
    ]),
    intentSummary: z.string().trim().min(1).max(300),
    needsClarification: z.boolean(),
    clarificationQuestion: z.string().trim().min(1).max(300).nullable(),
    steps: z.array(actionStepInputSchema).max(5),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.workflowType === 'UNSUPPORTED') {
      if (data.steps.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['steps'],
          message: 'UNSUPPORTED workflows must not include executable steps',
        });
      }
      return;
    }

    if (data.needsClarification) {
      if (!data.clarificationQuestion) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['clarificationQuestion'],
          message: 'clarificationQuestion is required when needsClarification is true',
        });
      }
      if (data.steps.length > 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['steps'],
          message: 'Clarification responses must not include executable steps',
        });
      }
      return;
    }

    if (data.steps.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['steps'],
        message: 'Actionable workflows must include at least one step',
      });
      return;
    }

    const actions = data.steps.map((s) => s.action);
    if (!isActionConsistentWithWorkflowType(data.workflowType, actions)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['steps'],
        message: `Actions [${actions.join(', ')}] are inconsistent with workflowType ${data.workflowType}`,
      });
    }
  });

export type AiIntentOutput = z.infer<typeof aiIntentOutputSchema>;
