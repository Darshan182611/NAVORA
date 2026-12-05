import { ApiEnvelope } from '../types/api';
import { apiClient } from './apiClient';

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  environment: string;
  db: string;
  locale: {
    currency: string;
    timezone: string;
  };
  timestamp: string;
}

export async function fetchHealth(): Promise<HealthStatus> {
  const res = await apiClient.get<ApiEnvelope<HealthStatus>>('/health', {
    // 503 degraded still returns valid JSON envelope
    validateStatus: (s) => s === 200 || s === 503,
  });
  if (!res.data.data) {
    throw new Error('Health response missing data');
  }
  return res.data.data;
}
