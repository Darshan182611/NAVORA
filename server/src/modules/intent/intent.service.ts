import { env } from '../../config/env';
import { hasPermission, Permission } from '../../config/permissions';
import {
  ActionRiskLevel,
  getActionDefinition,
  listAllowedActionNames,
} from '../../engine/actionRegistry';
import { createWorkflowPlan } from '../../engine/workflowPlanner';
import { UserRole } from '../../models/User.model';
import { WorkflowStatus, WorkflowType } from '../../models/WorkflowRun.model';
import { recordAuditEvent } from '../audit/audit.service';
import { aiIntentOutputSchema } from './intent.schema';
import {
  IIntentProvider,
  IntentContext,
  IntentProviderError,
} from './providers/intentProvider.interface';
import { MockIntentProvider } from './providers/mockIntent.provider';
import { GeminiIntentProvider } from './providers/geminiIntent.provider';

export interface WorkflowPreviewStep {
  stepId: string;
  action: string;
  parameters: Record<string, unknown>;
  requiredPermission: Permission;
  userHasPermission: boolean;
  riskLevel: ActionRiskLevel;
  requiresApproval: boolean;
}

export interface InterpretIntentResult {
  workflowId: string | null;
  status: WorkflowStatus | 'CLARIFICATION_REQUIRED' | 'UNSUPPORTED';
  preview: {
    workflowType: WorkflowType;
    intentSummary: string;
    needsClarification: boolean;
    clarificationQuestion: string | null;
    steps: WorkflowPreviewStep[];
  };
}

function getCurrentIstDateString(): string {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(Date.now() + IST_OFFSET_MS);
  return istDate.toISOString().slice(0, 10);
}

export function buildIntentContext(): IntentContext {
  return {
    currency: env.DEFAULT_CURRENCY,
    timezone: env.DEFAULT_TIMEZONE,
    currentDateIst: getCurrentIstDateString(),
    allowedActions: listAllowedActionNames(),
  };
}

export function getDefaultIntentProvider(): IIntentProvider {
  return env.AI_PROVIDER === 'mock' ? new MockIntentProvider() : new GeminiIntentProvider();
}

export async function interpretUserIntent(input: {
  prompt: string;
  userId: string;
  userRole: UserRole;
  provider?: IIntentProvider;
}): Promise<InterpretIntentResult> {
  const provider = input.provider ?? getDefaultIntentProvider();
  const context = buildIntentContext();

  const rawOutput = await provider.interpret(input.prompt, context);

  const parsed = aiIntentOutputSchema.safeParse(rawOutput);
  if (!parsed.success) {
    await recordAuditEvent({
      userId: input.userId,
      action: 'INTENT_INTERPRET',
      permission: 'intent:interpret',
      decision: 'DENIED',
      result: 'FAILURE',
      metadata: {
        provider: provider.name,
        reason: 'AI_INVALID_OUTPUT',
      },
    });
    throw new IntentProviderError(
      502,
      'AI_INVALID_OUTPUT',
      'AI response failed strict schema validation',
    );
  }

  const intent = parsed.data;

  // Clarification or unsupported requests do NOT create a persisted WorkflowRun
  if (intent.needsClarification || intent.workflowType === 'UNSUPPORTED') {
    await recordAuditEvent({
      userId: input.userId,
      action: 'INTENT_INTERPRET',
      permission: 'intent:interpret',
      decision: 'ALLOWED',
      result: 'PENDING',
      metadata: {
        provider: provider.name,
        workflowType: intent.workflowType,
        needsClarification: intent.needsClarification,
      },
    });

    return {
      workflowId: null,
      status: intent.needsClarification ? 'CLARIFICATION_REQUIRED' : 'UNSUPPORTED',
      preview: {
        workflowType: intent.workflowType,
        intentSummary: intent.intentSummary,
        needsClarification: intent.needsClarification,
        clarificationQuestion: intent.clarificationQuestion,
        steps: [],
      },
    };
  }

  const workflow = await createWorkflowPlan({
    userId: input.userId,
    rawPrompt: input.prompt,
    interpretedIntent: {
      workflowType: intent.workflowType,
      intentSummary: intent.intentSummary,
      needsClarification: false,
      clarificationQuestion: null,
    },
    proposedSteps: intent.steps.map((s) => ({
      action: s.action,
      parameters: s.parameters as Record<string, unknown>,
    })),
  });

  const previewSteps: WorkflowPreviewStep[] = workflow.steps.map((step) => {
    const actionDef = getActionDefinition(step.action);
    if (!actionDef) {
      throw new IntentProviderError(
        502,
        'AI_INVALID_OUTPUT',
        `Unregistered action ${step.action}`,
      );
    }

    return {
      stepId: step.stepId,
      action: step.action,
      parameters: step.input,
      requiredPermission: actionDef.requiredPermission,
      userHasPermission: hasPermission(input.userRole, actionDef.requiredPermission),
      riskLevel: actionDef.riskLevel,
      requiresApproval: actionDef.requiresApproval,
    };
  });

  await recordAuditEvent({
    workflowId: workflow._id,
    userId: input.userId,
    action: 'INTENT_INTERPRET',
    permission: 'intent:interpret',
    decision: 'ALLOWED',
    result: 'SUCCESS',
    metadata: {
      provider: provider.name,
      workflowType: intent.workflowType,
      actions: previewSteps.map((s) => s.action),
    },
  });

  return {
    workflowId: String(workflow._id),
    status: workflow.status,
    preview: {
      workflowType: intent.workflowType,
      intentSummary: intent.intentSummary,
      needsClarification: false,
      clarificationQuestion: null,
      steps: previewSteps,
    },
  };
}
