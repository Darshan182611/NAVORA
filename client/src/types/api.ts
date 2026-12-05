export type UserRole = 'VIEWER' | 'SUPPORT' | 'ADMIN';
export type UserStatus = 'ACTIVE' | 'DISABLED';

export type Permission =
  | 'products:read'
  | 'products:compare'
  | 'transactions:read'
  | 'payments:retry:request'
  | 'payments:retry:approve';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
}

export type WorkflowStatus =
  | 'PENDING'
  | 'VALIDATING'
  | 'AWAITING_APPROVAL'
  | 'RUNNING'
  | 'VERIFYING'
  | 'RECOVERING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type WorkflowType =
  | 'PRODUCT_COMPARISON'
  | 'PAYMENT_INVESTIGATION'
  | 'PAYMENT_RETRY'
  | 'UNSUPPORTED';

export type WorkflowStepStatus =
  | 'PENDING'
  | 'CLAIMED'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface WorkflowStep {
  stepId: string;
  action: string;
  input: Record<string, unknown>;
  output?: unknown;
  status: WorkflowStepStatus;
  attempts: number;
  idempotencyKey?: string;
  executionClaimId?: string | null;
  verified: boolean;
  error?: string | null;
  startedAt?: string | null;
  completedAt?: string | null;
}

export interface WorkflowRun {
  _id: string;
  userId: string;
  rawPrompt: string;
  interpretedIntent: {
    workflowType: WorkflowType;
    intentSummary: string;
    needsClarification: boolean;
    clarificationQuestion: string | null;
  };
  status: WorkflowStatus;
  steps: WorkflowStep[];
  errorCode: string | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowPreviewStep {
  stepId: string;
  action: string;
  parameters: Record<string, unknown>;
  requiredPermission: Permission;
  userHasPermission: boolean;
  riskLevel: 'READ_ONLY' | 'PROTECTED_WRITE';
  requiresApproval: boolean;
}

export interface InterpretIntentResponse {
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

export type ApprovalDecision = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';

export interface ApprovalRecord {
  _id: string;
  workflowId: string;
  stepId: string;
  requestedBy: string;
  approverId: string | null;
  decision: ApprovalDecision;
  comment: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}
