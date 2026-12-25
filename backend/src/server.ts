import type { Server } from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { connect, disconnect } from './db/connect';
import { startPurgeTrashJob } from './jobs/purgeTrash.job';
import { startRemindersJob } from './jobs/reminders.job';
import { Note } from './models/note.model';
import { createNoteRepository } from './repositories/note.repository';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function registerShutdownHandlers(server: Server): void {
  let shuttingDown = false;

  const shutdown = (signal: NodeJS.Signals): void => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'server.shutting_down');

    // Force exit if open connections keep the server from closing in time.
    setTimeout(() => {
      logger.error('server.shutdown_timeout');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    server.close(() => {
      disconnect()
        .then(() => {
          logger.info('server.stopped');
          process.exit(0);
        })
        .catch((err: unknown) => {
          logger.error({ err }, 'db.disconnect_failed');
          process.exit(1);
        });
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

process.on('unhandledRejection', (reason: unknown) => {
  logger.fatal({ err: reason }, 'process.unhandled_rejection');
  process.exit(1);
});

process.on('uncaughtException', (err: Error) => {
  logger.fatal({ err }, 'process.uncaught_exception');
  process.exit(1);
});

async function start(): Promise<void> {
  await connect(env.MONGODB_URI);

  const server = createApp().listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'server.started');
  });

  const notes = createNoteRepository(Note);
  startPurgeTrashJob({ notes, retentionDays: env.TRASH_RETENTION_DAYS, log: logger });
  startRemindersJob({ notes, log: logger });

  registerShutdownHandlers(server);
}

start().catch((err: unknown) => {
  logger.fatal({ err }, 'server.start_failed');
  process.exit(1);
});
