import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const TOKEN_BYTES = 32;

/** What a token looks like: 32 bytes as base64url. */
export const TOKEN_PATTERN = /^[\w-]{43}$/;

/** A random token for an emailed link. */
export function generateToken(): string {
  return randomBytes(TOKEN_BYTES).toString('base64url');
}

/**
 * What the database keeps instead of the token, so a leaked database gives nobody a working
 * link. A plain sha256 is enough: unlike a password, 32 random bytes can't be guessed.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Whether the token has this hash, taking equally long whatever the difference. */
export function tokenMatches(token: string, tokenHash: string): boolean {
  const actual = Buffer.from(hashToken(token), 'hex');
  const expected = Buffer.from(tokenHash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
