/** Body of every successful API response. */
export interface ApiSuccess<T> {
  success: true;
  data: T;
}

/** One problem in a request, e.g. a field that failed validation. */
export interface ErrorDetail {
  /** Dot path of the offending field, e.g. "title" or "checklist.0.text". */
  field?: string;
  /** Where the field came from. */
  location?: 'body' | 'query' | 'params';
  message: string;
}

/** Body of every error response, produced only by the global error handler. */
export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details: ErrorDetail[];
    /** Development only, for 5xx errors. */
    stack?: string;
  };
  requestId?: string;
}
