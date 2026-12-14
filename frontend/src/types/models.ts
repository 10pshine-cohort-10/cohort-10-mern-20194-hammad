// Shapes shared with the backend API (see backend/src/types). Keep them in step.

/** Every successful API response: { success: true, data }. */
export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiErrorDetail {
  field?: string;
  location?: 'body' | 'query' | 'params';
  message: string;
}

/** Every failed API response body: { success: false, error, requestId }. */
export interface ApiErrorBody {
  success: false;
  error: { code: string; message: string; details: ApiErrorDetail[] };
  requestId?: string;
}

/** An API failure as the app sees it, whether the server answered or not. */
export interface ApiError {
  /** The server's error code, or NETWORK_ERROR / TIMEOUT / UNKNOWN_ERROR. */
  code: string;
  message: string;
  details: ApiErrorDetail[];
  /** HTTP status; 0 when no response arrived. */
  status: number;
  requestId?: string;
}

export type Theme = 'light' | 'dark' | 'system';
export type ViewMode = 'grid' | 'list';

export interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  preferences: { theme: Theme; viewMode: ViewMode };
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}
