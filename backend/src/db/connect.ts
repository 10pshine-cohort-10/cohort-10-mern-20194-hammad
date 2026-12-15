import mongoose from 'mongoose';
import { logger } from '../config/logger';

// Reject unknown filter fields, and strip $-operators from user-supplied query filters
// so a value like { "$ne": null } can't be smuggled into a query (NoSQL injection).
mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', true);

let listenersAttached = false;
/** True while disconnect() runs, so a planned shutdown is not logged as a lost connection. */
let closing = false;

function attachConnectionListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;

  const connection = mongoose.connection;
  connection.on('connected', () => logger.info({ dbName: connection.name }, 'db.connected'));
  connection.on('reconnected', () => logger.info('db.reconnected'));
  connection.on('disconnected', () => {
    if (closing) logger.info('db.disconnected');
    else logger.warn('db.disconnected');
  });
  connection.on('error', (err: Error) => logger.error({ err }, 'db.error'));
}

/** Opens the MongoDB connection. The URI is never logged because it contains credentials. */
export async function connect(uri: string): Promise<void> {
  attachConnectionListeners();
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
}

export async function disconnect(): Promise<void> {
  closing = true;
  try {
    await mongoose.disconnect();
  } finally {
    closing = false;
  }
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}
