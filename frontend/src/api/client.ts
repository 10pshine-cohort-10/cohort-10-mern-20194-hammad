import axios, { AxiosError, AxiosHeaders, type AxiosRequestConfig } from 'axios';
import { API_URL } from '../config';
import type { ApiError, ApiErrorBody, ApiSuccess } from '../types/models';
import { CLIENT_ID } from '../utils/clientId';
import { filenameFrom, type DownloadedFile } from '../utils/download';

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
  // The id lets this tab ignore the realtime events that its own requests cause.
  headers: { 'Content-Type': 'application/json', 'X-Client-Id': CLIENT_ID },
});

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { success?: unknown }).success === false &&
    typeof (value as { error?: { code?: unknown } }).error?.code === 'string'
  );
}

/** A download asks for text, so its JSON error body arrives unparsed. */
function parseIfText(body: unknown): unknown {
  if (typeof body !== 'string') return body;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return body;
  }
}

/** Turns anything axios can throw into one ApiRequestError shape. */
export function normalizeError(err: unknown): ApiRequestError {
  if (err instanceof ApiRequestError) return err;

  if (axios.isAxiosError(err)) {
    const status = err.response?.status ?? 0;
    const body = parseIfText(err.response?.data);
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

let writesUnderWay = 0;
let writesMade = 0;

/** This tab's requests that change something: a list read while one is under way may be old. */
export const writes = {
  busy: (): boolean => writesUnderWay > 0,
  /** Grows with every such request. */
  count: (): number => writesMade,
};

/** Sends a request and returns the `data` of the { success, data } response. */
async function request<T>(
  config: AxiosRequestConfig,
  changes = config.method !== 'GET',
): Promise<T> {
  if (changes) {
    writesUnderWay++;
    writesMade++;
  }
  try {
    const response = await http.request<ApiSuccess<T>>(config);
    return response.data.data;
  } finally {
    if (changes) writesUnderWay--;
  }
}

/** Exports and imports carry many notes, so they may take longer than other requests. */
const TRANSFER_TIMEOUT_MS = 60_000;

/** Gets a file: its text as sent, and its name. */
async function download(url: string, config?: AxiosRequestConfig): Promise<DownloadedFile> {
  const response = await http.request<string>({
    timeout: TRANSFER_TIMEOUT_MS,
    ...config,
    method: 'GET',
    url,
    responseType: 'text',
  });
  return {
    text: response.data,
    filename: filenameFrom(
      AxiosHeaders.from(response.headers as AxiosHeaders).get('Content-Disposition'),
    ),
  };
}

/** Sends one file as the multipart field "file". */
function upload<T>(url: string, file: File, config?: AxiosRequestConfig): Promise<T> {
  const data = new FormData();
  data.append('file', file);
  return request<T>({
    timeout: TRANSFER_TIMEOUT_MS,
    // Instead of the JSON default; the browser adds the boundary.
    headers: { 'Content-Type': 'multipart/form-data' },
    ...config,
    method: 'POST',
    url,
    data,
  });
}

export const api = {
  /** A POST that changes nothing, so lists can still be loaded while it is under way. */
  ask: <T>(url: string, data: unknown, config?: AxiosRequestConfig): Promise<T> =>
    request<T>({ ...config, method: 'POST', url, data }, false),
  download,
  upload,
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
