import { parse } from 'cookie';
import type { CookieOptions, Response } from 'express';

export const AUTH_COOKIE_NAME = 'token';

/** The JWT in a raw Cookie header, for sockets: cookie-parser only sees Express requests. */
export function readAuthCookie(header: string | undefined): string | undefined {
  return (header && parse(header)[AUTH_COOKIE_NAME]) || undefined;
}

export interface AuthCookieConfig {
  /** HTTPS only. On in production unless COOKIE_SECURE says otherwise. */
  secure: boolean;
  /** Same lifetime as the JWT inside it. */
  maxAgeMs: number;
}

/**
 * httpOnly: page scripts can't read it (XSS can't steal the session).
 * sameSite=lax: not sent on cross-site POSTs (basic CSRF protection).
 */
function baseOptions({ secure }: AuthCookieConfig): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure, path: '/' };
}

export function setAuthCookie(res: Response, token: string, config: AuthCookieConfig): void {
  res.cookie(AUTH_COOKIE_NAME, token, { ...baseOptions(config), maxAge: config.maxAgeMs });
}

/** Browsers only delete a cookie when the clearing options match the ones it was set with. */
export function clearAuthCookie(res: Response, config: AuthCookieConfig): void {
  res.clearCookie(AUTH_COOKIE_NAME, baseOptions(config));
}
