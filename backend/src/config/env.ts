import dotenv from 'dotenv';
import { z } from 'zod';
import { DURATION_PATTERN } from '../utils/duration';

dotenv.config({ quiet: true });

/** True for "http://host:port" with at most a trailing slash: nothing a CORS origin lacks. */
function isOriginOnly(value: string): boolean {
  // zod still runs this refinement after z.url() has failed, so the value may not parse.
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.pathname === '/' && url.search === '' && url.hash === '';
}

/**
 * A bare http(s) origin: a trailing slash or path would never equal the browser's Origin
 * header. "http://localhost:5173/" is normalized.
 */
const origin = (name: string) =>
  z
    .url({ protocol: /^https?$/, error: `${name} must be an http(s) URL` })
    .refine(isOriginOnly, {
      error: `${name} must be an origin only (no path, query or hash), e.g. http://localhost:5173`,
    })
    .transform((value) => new URL(value).origin);

/** An optional setting: left empty in .env means not set. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    // The public address of the frontend: links in emails start with it.
    CLIENT_URL: origin('CLIENT_URL').default('http://localhost:5173'),
    // The origins whose pages may use the API, separated by commas. Default: CLIENT_URL.
    CORS_ORIGINS: optional(
      z
        .string()
        .transform((value) => value.split(',').map((item) => item.trim()))
        .pipe(z.array(origin('Each of CORS_ORIGINS'))),
    ),
    // How many reverse proxies stand in front of the server. Too low, and all users share the
    // proxy's address in the rate limits; too high, and clients can make up their address.
    TRUST_PROXY: optional(z.coerce.number().int().min(0).max(10)).transform((hops) => hops ?? 0),
    MONGODB_URI: z
      .string({ error: 'MONGODB_URI is required (see backend/.env.example)' })
      .regex(/^mongodb(\+srv)?:\/\//, 'MONGODB_URI must start with mongodb:// or mongodb+srv://'),
    JWT_SECRET: z
      .string({ error: 'JWT_SECRET is required (see backend/.env.example)' })
      .min(32, 'JWT_SECRET must be at least 32 characters'),
    // A number and a unit: s (seconds), m (minutes), h (hours) or d (days).
    JWT_EXPIRES_IN: z
      .string()
      .regex(DURATION_PATTERN, 'JWT_EXPIRES_IN must look like 30m, 12h or 1d')
      .default('1d'),
    // Secure (HTTPS-only) auth cookie. Unset: on in production, off otherwise.
    COOKIE_SECURE: z
      .enum(['true', 'false'], { error: 'COOKIE_SECURE must be true or false' })
      .optional()
      .transform((value) => (value === undefined ? undefined : value === 'true')),
    // The API documentation at /api/docs. Unset: off in production, on otherwise.
    ENABLE_DOCS: optional(
      z.enum(['true', 'false'], { error: 'ENABLE_DOCS must be true or false' }),
    ).transform((value) => (value === undefined ? undefined : value === 'true')),
    // How long a note stays in the trash before the nightly job deletes it for good.
    TRASH_RETENTION_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
    // Outgoing email. Without SMTP_HOST no email is sent; the app works without it.
    SMTP_HOST: optional(z.string()),
    SMTP_PORT: optional(z.coerce.number().int().min(1).max(65535)).transform((port) => port ?? 587),
    // TLS from the start (port 465). Otherwise the connection is upgraded if the server can.
    SMTP_SECURE: optional(
      z.enum(['true', 'false'], { error: 'SMTP_SECURE must be true or false' }),
    ).transform((value) => value === 'true'),
    SMTP_USER: optional(z.string()),
    SMTP_PASS: optional(z.string()),
    MAIL_FROM: optional(z.string()).transform((from) => from ?? 'Inkwell <no-reply@inkwell.local>'),
    // Where attachments and profile pictures are kept. Without it, uploads answer 503.
    CLOUDINARY_CLOUD_NAME: optional(z.string()),
    CLOUDINARY_API_KEY: optional(z.string()),
    CLOUDINARY_API_SECRET: optional(z.string()),
    // Writing help. Without a key the app works, and the AI requests answer 503.
    GROQ_API_KEY: optional(z.string()),
    // Must support strict JSON schemas (console.groq.com/docs/structured-outputs).
    GROQ_MODEL: optional(z.string()).transform((model) => model ?? 'openai/gpt-oss-120b'),
  })
  .refine((env) => Boolean(env.SMTP_USER) === Boolean(env.SMTP_PASS), {
    path: ['SMTP_PASS'],
    error: 'Set both SMTP_USER and SMTP_PASS, or neither',
  })
  .refine(
    (env) => {
      const cloudinary = [
        env.CLOUDINARY_CLOUD_NAME,
        env.CLOUDINARY_API_KEY,
        env.CLOUDINARY_API_SECRET,
      ];
      return cloudinary.every(Boolean) || !cloudinary.some(Boolean);
    },
    {
      path: ['CLOUDINARY_API_SECRET'],
      error: 'Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET, or none',
    },
  )
  .refine((env) => env.CORS_ORIGINS?.includes(env.CLIENT_URL) ?? true, {
    path: ['CORS_ORIGINS'],
    error: 'CORS_ORIGINS must include CLIENT_URL',
  })
  .transform((env) => ({ ...env, CORS_ORIGINS: env.CORS_ORIGINS ?? [env.CLIENT_URL] }));

export type Env = z.infer<typeof envSchema>;

/**
 * Validates environment variables and returns a frozen config object.
 * Throws one error listing every problem, so the server refuses to start with bad config.
 */
export function parseEnv(source: NodeJS.ProcessEnv): Readonly<Env> {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return Object.freeze(result.data);
}

export const env = parseEnv(process.env);
