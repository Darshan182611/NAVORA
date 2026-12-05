import axios, { AxiosError } from 'axios';
import { ApiEnvelope } from '../types/api';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api/v1';
const CSRF_COOKIE_NAME = 'navora_csrf';
const STATE_CHANGING_METHODS = new Set(['post', 'put', 'patch', 'delete']);

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

function readCookie(name: string): string | null {
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

async function ensureCsrfToken(): Promise<string | null> {
  const existing = readCookie(CSRF_COOKIE_NAME);
  if (existing) {
    return existing;
  }

  try {
    const res = await axios.get<ApiEnvelope<{ csrfToken: string }>>(`${API_BASE_URL}/auth/csrf`, {
      withCredentials: true,
    });
    return res.data.data?.csrfToken ?? readCookie(CSRF_COOKIE_NAME);
  } catch {
    return null;
  }
}

apiClient.interceptors.request.use(async (config) => {
  const method = (config.method || 'get').toLowerCase();
  if (STATE_CHANGING_METHODS.has(method)) {
    const token = await ensureCsrfToken();
    if (token) {
      config.headers.set('X-CSRF-Token', token);
    }
  }
  return config;
});

export interface NormalizedApiError {
  code: string;
  message: string;
  status: number;
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  if (axios.isAxiosError(error)) {
    const axiosErr = error as AxiosError<ApiEnvelope<unknown>>;
    const status = axiosErr.response?.status ?? 0;
    const apiErr = axiosErr.response?.data?.error;
    if (apiErr) {
      return {
        code: apiErr.code,
        message: apiErr.message,
        status,
      };
    }
    return {
      code: 'NETWORK_ERROR',
      message: axiosErr.message || 'Unable to reach NAVORA API',
      status,
    };
  }

  return {
    code: 'UNKNOWN_ERROR',
    message: error instanceof Error ? error.message : 'An unexpected error occurred',
    status: 0,
  };
}
