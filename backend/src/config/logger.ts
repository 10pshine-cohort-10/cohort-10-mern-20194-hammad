import pino, { type Logger, type LoggerOptions } from 'pino';
import { env } from './env';

const SECRET_KEYS = [
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'token',
  'tokenHash',
  'cookie',
  'authorization',
];

/**
 * Paths pino replaces with "[REDACTED]" so secrets never reach the logs: the keys above, in the
 * logged object, in an object in it, and in a request or response. A safety net: code should not
 * log them at all. Not "*.*.": pino would then walk through every request object it is given.
 */
export const REDACT_PATHS: string[] = [
  ...['', '*.', 'req.headers.', 'req.body.', 'res.headers.'].flatMap((prefix) =>
    SECRET_KEYS.map((key) => prefix + key),
  ),
  '["set-cookie"]',
  '*["set-cookie"]',
  'res.headers["set-cookie"]',
];

export function buildLoggerOptions(
  config: Pick<typeof env, 'NODE_ENV' | 'LOG_LEVEL'>,
): LoggerOptions {
  return {
    level: config.LOG_LEVEL,
    base: { service: 'inkwell-api', env: config.NODE_ENV },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
    // Human-readable logs in development only; JSON everywhere else.
    transport:
      config.NODE_ENV === 'development'
        ? {
            target: 'pino-pretty',
            options: { colorize: true, translateTime: 'SYS:HH:MM:ss', ignore: 'pid,hostname' },
          }
        : undefined,
  };
}

export const logger: Logger = pino(buildLoggerOptions(env));
