import { useState, type ReactElement } from 'react';
import { Link, useSearchParams } from 'react-router';
import { authApi } from '../api/auth.api';
import { AuthLayout } from '../components/auth/AuthLayout';
import { ResetPasswordForm } from '../components/auth/ResetPasswordForm';
import { useAuth } from '../hooks/useAuth';
import styles from './PasswordPages.module.css';

type View = 'form' | 'done' | 'used' | 'expired' | 'invalid';

const HEADINGS: Record<View, { title: string; text: string }> = {
  form: { title: 'Choose a new password', text: 'You’ll be logged out on all your devices.' },
  done: {
    title: 'Password changed',
    text: 'You were logged out everywhere. Log in with your new password.',
  },
  used: { title: 'This link was already used', text: 'Each link works once.' },
  expired: { title: 'This link has expired', text: 'Links work for 30 minutes.' },
  invalid: {
    title: 'This link doesn’t work',
    text: 'It may have expired or been replaced by a newer one, or part of it is missing.',
  },
};

/** /reset-password?token=…: where the link in the email leads. */
export function ResetPasswordPage(): ReactElement {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { status, updateUser, endSession } = useAuth();
  const [view, setView] = useState<View>(token ? 'form' : 'invalid');

  const onReset = (): void => {
    setView('done');
    // The reset ended this browser's session too, unless it belongs to another account.
    if (status === 'authenticated') authApi.me().then(updateUser, endSession);
  };

  const onBadLink = (code: string): void => {
    if (code === 'TOKEN_USED') setView('used');
    else setView(code === 'TOKEN_EXPIRED' ? 'expired' : 'invalid');
  };

  const { title, text } = HEADINGS[view];
  return (
    <AuthLayout title={title} text={text}>
      <div className={styles.body}>
        {view === 'form' && (
          <ResetPasswordForm token={token} onReset={onReset} onBadLink={onBadLink} />
        )}
        {view === 'done' && <Link to="/auth">Log in</Link>}
        {view !== 'form' && view !== 'done' && (
          <div className={styles.links}>
            <Link to="/forgot-password">Get a new link</Link>
            <Link to="/auth">Back to log in</Link>
          </div>
        )}
      </div>
    </AuthLayout>
  );
}
