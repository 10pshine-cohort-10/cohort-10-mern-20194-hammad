import pino, { type Logger, type LoggerOptions } from 'pino';
import { env } from './env';

/** Paths pino replaces with "[REDACTED]" so secrets never reach the logs. */
export const REDACT_PATHS: string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'password',
  'passwordHash',
  'token',
  '*.password',
  '*.passwordHash',
  '*.currentPassword',
  '*.newPassword',
  '*.token',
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
