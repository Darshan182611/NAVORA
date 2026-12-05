import { ApiEnvelope, AuthUser, Permission } from '../types/api';
import { apiClient } from './apiClient';

export interface AuthSessionResponse {
  user: AuthUser;
  permissions: Permission[];
}

export async function login(email: string, password: string): Promise<AuthSessionResponse> {
  const res = await apiClient.post<ApiEnvelope<AuthSessionResponse>>('/auth/login', {
    email,
    password,
  });
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Login failed');
  }
  return res.data.data;
}

export async function logout(): Promise<void> {
  await apiClient.post<ApiEnvelope<{ loggedOut: boolean }>>('/auth/logout');
}

export async function fetchMe(): Promise<AuthSessionResponse> {
  const res = await apiClient.get<ApiEnvelope<AuthSessionResponse>>('/auth/me');
  if (!res.data.success || !res.data.data) {
    throw new Error(res.data.error?.message ?? 'Session unavailable');
  }
  return res.data.data;
}
