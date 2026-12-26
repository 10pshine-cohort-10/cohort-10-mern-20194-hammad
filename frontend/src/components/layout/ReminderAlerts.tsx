import { useCallback, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { notesApi } from '../../api/notes.api';
import { useAuth } from '../../hooks/useAuth';
import { useRealtimeEvent } from '../../hooks/useRealtimeEvent';
import { useToast } from '../../hooks/useToast';

/** Long enough to be noticed by someone busy elsewhere on the screen. */
export const REMINDER_TOAST_MS = 30_000;
/** With more than this many due at once, one toast sums them up. */
const MAX_SEPARATE = 3;

const EDITOR_OPEN = /\/notes\/[^/]+$/;

/**
 * Shows a toast for each reminder that falls due. The server announces them (reminder:due); this
 * then asks which are due since the last check. It also asks on loading and on (re)connecting.
 * The time of the last check is kept for the browser tab, so being offline or reloading misses
 * nothing.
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
  const checkNow = useRef<() => void>(() => undefined);
  useEffect(() => {
    if (!userId) return undefined;
    const key = `inkwell.reminders.${userId}`;
    let active = true;
    let checking = false;
    let again = false;

    const go = (path: string): void => {
      // Leaving an open editor would lose its unsaved changes.
      if (EDITOR_OPEN.test(latest.current.pathname)) {
        toast.show('Close the note you have open first.');
        return;
      }
      void latest.current.navigate(path);
    };

    const check = async (): Promise<void> => {
      if (checking) {
        // Announced after the server answered: ask once more.
        again = true;
        return;
      }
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
        if (again && active) {
          again = false;
          void check();
        }
      }
    };

    checkNow.current = () => void check();
    void check();
    return () => {
      active = false;
      checkNow.current = () => undefined;
    };
  }, [userId, toast]);

  const onAnnounced = useCallback(() => checkNow.current(), []);
  useRealtimeEvent('reminder:due', onAnnounced);
  useRealtimeEvent('connected', onAnnounced);

  return null;
}
