import { createTransport } from 'nodemailer';
import type { Logger } from 'pino';
import { AppError } from '../utils/AppError';
import type { EmailContent } from '../utils/emailTemplates';
import type { Env } from './env';

export interface Mailer {
  /** False when SMTP isn't configured: send() then only logs that it skipped the email. */
  readonly enabled: boolean;
  /** Rejects with a 502 EMAIL_NOT_SENT if the mail server doesn't take it. */
  send(to: string, content: EmailContent): Promise<void>;
}

export type MailConfig = Pick<
  Env,
  'SMTP_HOST' | 'SMTP_PORT' | 'SMTP_SECURE' | 'SMTP_USER' | 'SMTP_PASS' | 'MAIL_FROM'
>;

/** The part of a nodemailer transport that is used, so tests can pass a fake. */
export interface MailTransport {
  sendMail(message: {
    from: string;
    to: string;
    subject: string;
    text: string;
    html: string;
  }): Promise<unknown>;
}

/** A mail server that doesn't answer shouldn't keep a request waiting for minutes. */
const TIMEOUT_MS = 10_000;

function smtpTransport(config: MailConfig & { SMTP_HOST: string }): MailTransport {
  return createTransport({
    host: config.SMTP_HOST,
    port: config.SMTP_PORT,
    secure: config.SMTP_SECURE,
    ...(config.SMTP_USER &&
      config.SMTP_PASS && { auth: { user: config.SMTP_USER, pass: config.SMTP_PASS } }),
    connectionTimeout: TIMEOUT_MS,
    greetingTimeout: TIMEOUT_MS,
    socketTimeout: TIMEOUT_MS,
  });
}

/** SMTP errors quote the recipient, so only their codes are logged. */
function errorCodes(err: unknown): { code?: unknown; responseCode?: unknown } {
  if (typeof err !== 'object' || err === null) return {};
  const { code, responseCode } = err as { code?: unknown; responseCode?: unknown };
  return { code, responseCode };
}

/** Sends emails. Never logs a recipient, a link or a token: only the template's name. */
export function createMailer(
  config: MailConfig,
  log: Pick<Logger, 'info' | 'warn' | 'error'>,
  transport: MailTransport | null = config.SMTP_HOST
    ? smtpTransport({ ...config, SMTP_HOST: config.SMTP_HOST })
    : null,
): Mailer {
  return {
    enabled: transport !== null,

    async send(to, { template, subject, text, html }) {
      if (!transport) {
        log.warn({ template }, 'email.skipped');
        return;
      }
      try {
        await transport.sendMail({ from: config.MAIL_FROM, to, subject, text, html });
        log.info({ template }, 'email.sent');
      } catch (err) {
        log.error({ template, ...errorCodes(err) }, 'email.failed');
        throw new AppError(
          'The email could not be sent. Please try again later.',
          502,
          'EMAIL_NOT_SENT',
        );
      }
    },
  };
}
