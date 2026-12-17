/** Body of every successful API response. Error bodies are added with the error handler. */
export interface ApiSuccess<T> {
  success: true;
  data: T;
}
