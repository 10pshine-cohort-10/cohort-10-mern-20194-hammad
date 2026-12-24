import { schedule, type ScheduledTask } from 'node-cron';
import type { Logger } from 'pino';
import type { NoteRepository } from '../repositories/note.repository';
import { MS_PER_DAY } from '../utils/duration';

/** Every day at 03:00, server time. */
export const PURGE_TRASH_SCHEDULE = '0 3 * * *';

export interface PurgeTrashDeps {
  notes: Pick<NoteRepository, 'deleteTrashedBefore'>;
  retentionDays: number;
  log: Pick<Logger, 'info' | 'error'>;
}

/** Deletes the notes that have been in the trash for longer than the retention period. */
export async function purgeTrash({ notes, retentionDays, log }: PurgeTrashDeps): Promise<void> {
  try {
    const cutoff = new Date(Date.now() - retentionDays * MS_PER_DAY);
    const deletedCount = await notes.deleteTrashedBefore(cutoff);
    log.info({ deletedCount, retentionDays }, 'trash.purged');
  } catch (err) {
    // Nothing is lost: the next run deletes whatever this one could not.
    log.error({ err }, 'trash.purge_failed');
  }
}

/** Starts the daily purge. Called by server.ts only, so tests and scripts never run it. */
export function startPurgeTrashJob(deps: PurgeTrashDeps): ScheduledTask {
  return schedule(PURGE_TRASH_SCHEDULE, () => purgeTrash(deps), {
    name: 'purge-trash',
    noOverlap: true,
  });
}
