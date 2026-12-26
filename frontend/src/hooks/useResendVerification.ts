import { useCallback, useState } from 'react';
import { authApi } from '../api/auth.api';
import { ApiRequestError } from '../api/client';
import { errorMessage } from '../context/noteMoves';
import { useAuth } from './useAuth';
import { useToast } from './useToast';

/** Asks for a new confirmation email and says how it went. */
export function useResendVerification(): { sending: boolean; resend: () => Promise<void> } {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [sending, setSending] = useState(false);

  const resend = useCallback(async () => {
    setSending(true);
    try {
      await authApi.resendVerification();
      toast.success('Email sent. Open the link in it to confirm your address.');
    } catch (err) {
      if (user && err instanceof ApiRequestError && err.code === 'EMAIL_ALREADY_VERIFIED') {
        // Confirmed on another device meanwhile.
        updateUser({ ...user, isVerified: true });
        toast.success('Your email is already confirmed.');
      } else {
        toast.error(errorMessage(err));
      }
    } finally {
      setSending(false);
    }
  }, [user, updateUser, toast]);

  return { sending, resend };
}
