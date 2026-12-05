import { ApiEnvelope, ApprovalRecord, WorkflowRun } from '../types/api';
import { apiClient } from './apiClient';

export async function listApprovals(): Promise<ApprovalRecord[]> {
  const res = await apiClient.get<ApiEnvelope<{ approvals: ApprovalRecord[] }>>('/approvals');
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Failed to load approvals');
  }
  return res.data.data.approvals;
}

export async function decideApproval(
  approvalId: string,
  decision: 'APPROVED' | 'REJECTED',
  comment?: string,
): Promise<{ approval: ApprovalRecord; workflow: WorkflowRun }> {
  const res = await apiClient.post<
    ApiEnvelope<{ approval: ApprovalRecord; workflow: WorkflowRun }>
  >(`/approvals/${approvalId}/decide`, {
    decision,
    ...(comment?.trim() ? { comment: comment.trim() } : {}),
  });
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Approval decision failed');
  }
  return res.data.data;
}
