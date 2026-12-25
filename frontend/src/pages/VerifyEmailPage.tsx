import { useEffect, useRef, useState, type ReactElement } from 'react';
import { Link, useSearchParams } from 'react-router';
import { authApi } from '../api/auth.api';
import { ApiRequestError } from '../api/client';
import { Button } from '../components/common/Button';
import { Logo } from '../components/common/Logo';
import { Spinner } from '../components/common/Spinner';
import { useAuth } from '../hooks/useAuth';
import { useResendVerification } from '../hooks/useResendVerification';
import styles from './VerifyEmailPage.module.css';

type Result = 'checking' | 'confirmed' | 'used' | 'expired' | 'invalid' | 'failed';

const TEXTS: Record<Exclude<Result, 'checking'>, { title: string; text: string }> = {
  confirmed: { title: 'Email confirmed', text: 'Thank you. Your email address is confirmed.' },
  used: {
    title: 'This link was already used',
    text: 'Each link works once. If you opened it before, your email address is confirmed.',
  },
  expired: { title: 'This link has expired', text: 'Links work for 24 hours.' },
  invalid: {
    title: 'This link doesn’t work',
    text: 'It may have expired or been replaced by a newer one, or part of it is missing.',
  },
  failed: { title: 'Something went wrong', text: 'We could not check the link right now.' },
};

function resultOf(err: unknown): Result {
  if (!(err instanceof ApiRequestError) || err.status !== 400) return 'failed';
  if (err.code === 'TOKEN_USED') return 'used';
  return err.code === 'TOKEN_EXPIRED' ? 'expired' : 'invalid';
}

/** /verify-email?token=…: where the link in the email leads, logged in or not. */
export function VerifyEmailPage(): ReactElement {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const { user, status, updateUser } = useAuth();
  const { sending, resend } = useResendVerification();
  const [result, setResult] = useState<Result>(token ? 'checking' : 'invalid');
  const [attempt, setAttempt] = useState(0);

  // A link works once, so each attempt sends one request even if the effect runs twice.
  const request = useRef<{ attempt: number; answer: Promise<Result> } | null>(null);
  useEffect(() => {
    if (!token) return undefined;
    if (request.current?.attempt !== attempt) {
      const answer = authApi.verifyEmail(token).then((): Result => 'confirmed', resultOf);
      request.current = { attempt, answer };
    }
    let active = true;
    void request.current.answer.then((next) => {
      if (active) setResult(next);
    });
    return () => {
      active = false;
    };
  }, [token, attempt]);

  // The session may have been restored before the address was confirmed.
  useEffect(() => {
    if (result === 'confirmed' && user && !user.isVerified) {
      updateUser({ ...user, isVerified: true });
    }
  }, [result, user, updateUser]);

  if (result === 'checking') {
    return (
      <main className={styles.page}>
        <Spinner size="lg" label="Confirming your email" />
      </main>
    );
  }

  const { title, text } = TEXTS[result];
  const needsLink = result === 'expired' || result === 'invalid' || result === 'used';
  return (
    <main className={styles.page}>
      <Logo size={40} />
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.text}>{text}</p>
      {needsLink && status === 'authenticated' && !user?.isVerified && (
        <Button loading={sending} onClick={() => void resend()}>
          Send me a new link
        </Button>
      )}
      {needsLink && user?.isVerified && (
        <p className={styles.text}>Your email address is already confirmed.</p>
      )}
      {needsLink && status === 'guest' && (
        <p className={styles.text}>If you need a new link, log in and choose “Resend email”.</p>
      )}
      {result === 'failed' && (
        <Button
          onClick={() => {
            setResult('checking');
            setAttempt((count) => count + 1);
          }}
        >
          Try again
        </Button>
      )}
      <Link to="/">{status === 'guest' ? 'Log in' : 'Go to my notes'}</Link>
    </main>
  );
}
