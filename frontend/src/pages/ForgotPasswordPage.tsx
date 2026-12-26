import { useState, type ReactElement } from 'react';
import { Link, useLocation } from 'react-router';
import { AuthLayout } from '../components/auth/AuthLayout';
import { ForgotPasswordForm } from '../components/auth/ForgotPasswordForm';
import { Button } from '../components/common/Button';
import styles from './PasswordPages.module.css';

/** /forgot-password: asks for a link by email. Never says whether the address has an account. */
export function ForgotPasswordPage(): ReactElement {
  const typed = (useLocation().state as { email?: string } | null)?.email ?? '';
  const [email, setEmail] = useState(typed);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <AuthLayout
        title="Check your email"
        text={`If ${email} has an Inkwell account, a link to choose a new password is on its way. It works once, for 30 minutes.`}
      >
        <div className={styles.body} role="status">
          <p>Nothing after a minute? Look in your spam folder, or check the address.</p>
          <div className={styles.links}>
            <Button variant="secondary" onClick={() => setSent(false)}>
              Try again
            </Button>
            <Link to="/auth">Back to log in</Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Forgot your password?"
      text="Enter your email address and we’ll send you a link to choose a new one."
    >
      <div className={styles.body}>
        <ForgotPasswordForm
          initialEmail={email}
          onSent={(address) => {
            setEmail(address);
            setSent(true);
          }}
        />
        <Link to="/auth">Back to log in</Link>
      </div>
    </AuthLayout>
  );
}
