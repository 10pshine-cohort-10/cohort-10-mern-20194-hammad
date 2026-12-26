import { createServer } from 'node:http';
import { createApp } from './app';
import { createFileStorage } from './config/cloudinary';
import { env } from './config/env';
import { logger } from './config/logger';
import { createContainer } from './container';
import { connect, disconnect } from './db/connect';
import { startPurgeTrashJob } from './jobs/purgeTrash.job';
import { startRemindersJob } from './jobs/reminders.job';
import { Note } from './models/note.model';
import { createNoteRepository } from './repositories/note.repository';
import { createRealtimeService } from './services/realtime.service';
import {
  authenticateSockets,
  createSocketServer,
  type RealtimeServer,
} from './sockets/socketServer';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function registerShutdownHandlers(io: RealtimeServer): void {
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

    // Disconnects every client, then closes the HTTP server.
    void io.close(() => {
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

  const io = createSocketServer(env.CORS_ORIGINS);
  const realtime = createRealtimeService(io);
  const files = createFileStorage(env, logger);
  const container = createContainer({ realtime, files });
  authenticateSockets(io, { authenticate: container.authenticate, log: logger });

  const server = createServer(createApp(container));
  io.attach(server);
  server.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'server.started');
  });

  const notes = createNoteRepository(Note);
  startPurgeTrashJob({ notes, files, retentionDays: env.TRASH_RETENTION_DAYS, log: logger });
  startRemindersJob({ notes, realtime, log: logger });

  registerShutdownHandlers(io);
}

start().catch((err: unknown) => {
  logger.fatal({ err }, 'server.start_failed');
  process.exit(1);
});
