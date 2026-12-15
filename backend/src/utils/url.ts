/**
 * The URL without its query string, for logs and error messages: query values can hold
 * secrets (e.g. ?token=...) that property-based log redaction cannot reach inside a string.
 */
export function stripQuery(url: string | undefined): string {
  if (!url) return '';
  const queryStart = url.indexOf('?');
  return queryStart === -1 ? url : url.slice(0, queryStart);
}
