import { escapeHtml } from './escapeHtml';

export interface EmailContent {
  /** For the logs, which never get the recipient or the content. */
  template: string;
  subject: string;
  text: string;
  html: string;
}

interface LinkEmail {
  template: string;
  subject: string;
  name: string;
  /** What the email is about, before the link. */
  intro: string;
  button: string;
  link: string;
  /** Small print after the link. */
  note: string;
}

/** An email with one link. Styles are inline: many mail programs ignore anything else. */
function linkEmail({
  template,
  subject,
  name,
  intro,
  button,
  link,
  note,
}: LinkEmail): EmailContent {
  const text = `Hi ${name},\n\n${intro}\n\n${link}\n\n${note}\n\nInkwell\n`;
  const html = `<!DOCTYPE html>
<html lang="en">
  <body style="margin:0;padding:24px;background:#f7f6f3;color:#1f2a30;font-family:'Segoe UI',Arial,sans-serif;font-size:16px;line-height:1.5">
    <div style="max-width:480px;margin:0 auto;padding:32px;background:#ffffff;border:1px solid #e3e0d9;border-radius:12px">
      <p style="margin:0 0 24px;font-family:Georgia,serif;font-size:24px;font-weight:bold">Inkwell</p>
      <p>Hi ${escapeHtml(name)},</p>
      <p>${escapeHtml(intro)}</p>
      <p style="margin:24px 0">
        <a href="${escapeHtml(link)}" style="display:inline-block;padding:12px 20px;background:#2b5f75;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:bold">${escapeHtml(button)}</a>
      </p>
      <p style="color:#5b6b73;font-size:14px">If the button doesn’t work, copy this address into your browser:<br><a href="${escapeHtml(link)}" style="color:#2b5f75;word-break:break-all">${escapeHtml(link)}</a></p>
      <p style="color:#5b6b73;font-size:14px">${escapeHtml(note)}</p>
    </div>
  </body>
</html>
`;
  return { template, subject, text, html };
}

export function verifyEmailTemplate({ name, link }: { name: string; link: string }): EmailContent {
  return linkEmail({
    template: 'verify_email',
    subject: 'Confirm your email address for Inkwell',
    name,
    intro: 'Please confirm that this is your email address:',
    button: 'Confirm my email',
    link,
    note: 'The link works once, for 24 hours. If you didn’t create an Inkwell account, you can ignore this email.',
  });
}

export function resetPasswordTemplate({
  name,
  link,
}: {
  name: string;
  link: string;
}): EmailContent {
  return linkEmail({
    template: 'reset_password',
    subject: 'Reset your Inkwell password',
    name,
    intro: 'Someone asked to reset the password of your Inkwell account. Choose a new one here:',
    button: 'Choose a new password',
    link,
    note: 'The link works once, for 30 minutes. If it wasn’t you, you can ignore this email: your password stays the same.',
  });
}
