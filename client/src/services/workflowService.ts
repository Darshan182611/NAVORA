import { ApiEnvelope, InterpretIntentResponse, WorkflowRun } from '../types/api';
import { apiClient } from './apiClient';

export async function interpretPrompt(prompt: string): Promise<InterpretIntentResponse> {
  const res = await apiClient.post<ApiEnvelope<InterpretIntentResponse>>('/workflows/interpret', {
    prompt,
  });
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Intent interpretation failed');
  }
  return res.data.data;
}

export async function listWorkflows(): Promise<WorkflowRun[]> {
  const res = await apiClient.get<ApiEnvelope<{ workflows: WorkflowRun[] }>>('/workflows');
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Failed to load workflows');
  }
  return res.data.data.workflows;
}

export async function getWorkflowById(workflowId: string): Promise<WorkflowRun> {
  const res = await apiClient.get<ApiEnvelope<{ workflow: WorkflowRun }>>(`/workflows/${workflowId}`);
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Failed to load workflow');
  }
  return res.data.data.workflow;
}

export async function executeWorkflow(workflowId: string): Promise<WorkflowRun> {
  const res = await apiClient.post<ApiEnvelope<{ workflow: WorkflowRun }>>(
    `/workflows/${workflowId}/execute`,
  );
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Failed to execute workflow');
  }
  return res.data.data.workflow;
}

export async function cancelWorkflow(workflowId: string): Promise<WorkflowRun> {
  const res = await apiClient.post<ApiEnvelope<{ workflow: WorkflowRun }>>(
    `/workflows/${workflowId}/cancel`,
  );
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Failed to cancel workflow');
  }
  return res.data.data.workflow;
}

export async function recoverWorkflow(workflowId: string): Promise<WorkflowRun> {
  const res = await apiClient.post<ApiEnvelope<{ workflow: WorkflowRun }>>(
    `/workflows/${workflowId}/recover`,
  );
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Failed to recover workflow');
  }
  return res.data.data.workflow;
}
