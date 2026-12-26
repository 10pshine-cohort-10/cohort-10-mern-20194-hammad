import { schedule, type ScheduledTask } from 'node-cron';
import type { Logger } from 'pino';
import type { NoteRepository } from '../repositories/note.repository';
import type { RealtimeEmitter } from '../services/realtime.service';

/** Every minute. */
export const REMINDERS_SCHEDULE = '* * * * *';

export interface RemindersJobDeps {
  notes: Pick<NoteRepository, 'claimDueReminders'>;
  realtime: RealtimeEmitter;
  log: Pick<Logger, 'info' | 'error'>;
}

/**
 * Marks the reminders that have fallen due as sent, tells the user's open tabs and logs each
 * one (ids only, never the note's content).
 */
export async function sendDueReminders({
  notes,
  realtime,
  log,
}: RemindersJobDeps): Promise<number> {
  try {
    const due = await notes.claimDueReminders(new Date());
    for (const { userId, noteId } of due) {
      realtime.emitToUser(userId, 'reminder:due', { noteId });
      log.info({ userId, noteId, action: 'reminder_due' }, 'reminder.due');
    }
    return due.length;
  } catch (err) {
    // Nothing is lost: unsent reminders are picked up by the next run.
    log.error({ err }, 'reminders.failed');
    return 0;
  }
}

/** Starts the job. Called by server.ts only, so tests and scripts never run it. */
export function startRemindersJob(deps: RemindersJobDeps): ScheduledTask {
  return schedule(REMINDERS_SCHEDULE, () => sendDueReminders(deps), {
    name: 'reminders',
    noOverlap: true,
  });
}
