import type { ReactElement } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useRealtimeEvent } from '../../hooks/useRealtimeEvent';
import { useResendVerification } from '../../hooks/useResendVerification';
import { Button } from '../common/Button';
import styles from './VerifyEmailBanner.module.css';

/** Under the top bar until the user confirms their email address, here or in another tab. */
export function VerifyEmailBanner(): ReactElement | null {
  const { user, updateUser } = useAuth();
  const { sending, resend } = useResendVerification();
  useRealtimeEvent('user:verified', () => {
    if (user) updateUser({ ...user, isVerified: true });
  });

  if (!user || user.isVerified) return null;
  return (
    <section className={styles.banner} aria-label="Confirm your email">
      <p>
        Your email address isn’t confirmed yet. Open the link in our email to{' '}
        <strong>{user.email}</strong>, or get a new one.
      </p>
      <Button variant="secondary" size="sm" loading={sending} onClick={() => void resend()}>
        Resend email
      </Button>
    </section>
  );
}
