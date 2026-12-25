import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { notesApi } from '../../api/notes.api';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';

export const REMINDER_POLL_MS = 60_000;
/** Long enough to be noticed by someone busy elsewhere on the screen. */
export const REMINDER_TOAST_MS = 30_000;
/** With more than this many due at once, one toast sums them up. */
const MAX_SEPARATE = 3;

const EDITOR_OPEN = /\/notes\/[^/]+$/;

/**
 * Asks the server every minute which reminders have fallen due, and shows a toast for each.
 * The time of the last check is kept for the browser tab, so a reload misses nothing. (Step 23
 * replaces the polling with Socket.IO.)
 */
export function ReminderAlerts(): null {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const latest = useRef({ navigate, pathname });
  useEffect(() => {
    latest.current = { navigate, pathname };
  });

  const userId = user?.id;
  useEffect(() => {
    if (!userId) return undefined;
    const key = `inkwell.reminders.${userId}`;
    let active = true;
    let checking = false;

    const go = (path: string): void => {
      // Leaving an open editor would lose its unsaved changes.
      if (EDITOR_OPEN.test(latest.current.pathname)) {
        toast.show('Close the note you have open first.');
        return;
      }
      void latest.current.navigate(path);
    };

    const check = async (): Promise<void> => {
      if (checking) return;
      checking = true;
      try {
        const { notes, checkedAt } = await notesApi.dueReminders(
          sessionStorage.getItem(key) ?? undefined,
        );
        if (!active) return;
        sessionStorage.setItem(key, checkedAt);
        if (notes.length > MAX_SEPARATE) {
          toast.show(`${notes.length} reminders are due`, 'info', {
            action: { label: 'View', onClick: () => go('/reminders') },
            durationMs: REMINDER_TOAST_MS,
          });
          return;
        }
        for (const note of notes) {
          toast.show(`Reminder: ${note.title.trim() || 'Untitled note'}`, 'info', {
            action: { label: 'Open', onClick: () => go(`/notes/${note.id}`) },
            durationMs: REMINDER_TOAST_MS,
          });
        }
      } catch {
        // Offline or a server error: the next check starts from the same time.
      } finally {
        checking = false;
      }
    };

    void check();
    const timer = setInterval(() => void check(), REMINDER_POLL_MS);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [userId, toast]);

  return null;
}
