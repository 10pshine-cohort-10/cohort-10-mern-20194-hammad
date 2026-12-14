import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { UnauthorizedError } from './AppError';

const ALGORITHM = 'HS256';

/** What the token proves: the user id (sub) and the user's tokenVersion when it was issued (tv). */
export interface AuthTokenPayload {
  sub: string;
  tv: number;
}

const payloadSchema = z.object({
  sub: z.string().min(1),
  tv: z.number().int().min(0),
});

export interface TokenService {
  sign(payload: AuthTokenPayload): string;
  /** Returns the payload, or throws a 401 for a missing, forged, malformed or expired token. */
  verify(token: string): AuthTokenPayload;
}

export interface TokenServiceOptions {
  secret: string;
  expiresInSeconds: number;
}

export function createTokenService({
  secret,
  expiresInSeconds,
}: TokenServiceOptions): TokenService {
  return {
    sign({ sub, tv }) {
      return jwt.sign({ tv }, secret, {
        subject: sub,
        expiresIn: expiresInSeconds,
        algorithm: ALGORITHM,
      });
    },

    verify(token) {
      let decoded: unknown;
      try {
        // Pin the algorithm so a token signed any other way (including "none") is rejected.
        decoded = jwt.verify(token, secret, { algorithms: [ALGORITHM] });
      } catch {
        throw new UnauthorizedError('Your session is invalid or has expired', 'INVALID_TOKEN');
      }
      const parsed = payloadSchema.safeParse(decoded);
      if (!parsed.success) {
        throw new UnauthorizedError('Your session is invalid or has expired', 'INVALID_TOKEN');
      }
      return parsed.data;
    },
  };
}
