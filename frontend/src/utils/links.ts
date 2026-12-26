/** Links may only point to web pages or email addresses, as on the server. */
export function isAllowedLink(url: string): boolean {
  return /^(?:https?:\/\/|mailto:)\S+$/i.test(url.trim());
}

/** Adds "https://" to a bare address such as "example.com"; leaves mailto: and http(s): alone. */
export function normalizeUrl(raw: string): string {
  const url = raw.trim();
  if (!url || /^[a-z][a-z\d+.-]*:/i.test(url)) return url;
  return `https://${url}`;
}
