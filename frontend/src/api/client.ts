import axios, { AxiosError, type AxiosRequestConfig } from 'axios';
import { API_URL } from '../config';
import type { ApiError, ApiErrorBody, ApiSuccess } from '../types/models';

/** Thrown by every API helper: an Error that also carries the normalized ApiError fields. */
export class ApiRequestError extends Error implements ApiError {
  readonly code: string;
  readonly details: ApiError['details'];
  readonly status: number;
  readonly requestId?: string;

  constructor(error: ApiError) {
    super(error.message);
    this.name = 'ApiRequestError';
    this.code = error.code;
    this.details = error.details;
    this.status = error.status;
    if (error.requestId !== undefined) this.requestId = error.requestId;
  }
}

export const http = axios.create({
  baseURL: API_URL,
  // Send and receive the httpOnly auth cookie.
  withCredentials: true,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
});

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { success?: unknown }).success === false &&
    typeof (value as { error?: { code?: unknown } }).error?.code === 'string'
  );
}

/** Turns anything axios can throw into one ApiRequestError shape. */
export function normalizeError(err: unknown): ApiRequestError {
  if (err instanceof ApiRequestError) return err;

  if (axios.isAxiosError(err)) {
    const status = err.response?.status ?? 0;
    const body: unknown = err.response?.data;
    if (isApiErrorBody(body)) {
      return new ApiRequestError({
        ...body.error,
        status,
        ...(body.requestId !== undefined && { requestId: body.requestId }),
      });
    }
    if (err.code === AxiosError.ECONNABORTED || err.code === AxiosError.ETIMEDOUT) {
      return new ApiRequestError({
        code: 'TIMEOUT',
        message: 'The server took too long to respond. Please try again.',
        details: [],
        status,
      });
    }
    if (!err.response) {
      return new ApiRequestError({
        code: 'NETWORK_ERROR',
        message: 'Cannot reach the server. Check your connection and try again.',
        details: [],
        status: 0,
      });
    }
    return new ApiRequestError({
      code: 'UNKNOWN_ERROR',
      message: `Request failed (${status})`,
      details: [],
      status,
    });
  }

  return new ApiRequestError({
    code: 'UNKNOWN_ERROR',
    message: err instanceof Error ? err.message : 'Something went wrong',
    details: [],
    status: 0,
  });
}

type UnauthorizedHandler = (error: ApiRequestError) => void;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/** Called on every 401 (the auth step uses it to log out). Pass null to remove it. */
export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler;
}

http.interceptors.response.use(undefined, (err: unknown) => {
  const error = normalizeError(err);
  if (error.status === 401) unauthorizedHandler?.(error);
  return Promise.reject(error);
});

/** Sends a request and returns the `data` of the { success, data } response. */
async function request<T>(config: AxiosRequestConfig): Promise<T> {
  const response = await http.request<ApiSuccess<T>>(config);
  return response.data.data;
}

export const api = {
  get: <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'GET', url }),
  post: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'POST', url, data }),
  put: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'PUT', url, data }),
  patch: <T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'PATCH', url, data }),
  delete: <T>(url: string, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'DELETE', url }),
};
