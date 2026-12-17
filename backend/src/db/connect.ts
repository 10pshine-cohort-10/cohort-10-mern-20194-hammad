import mongoose from 'mongoose';
import { logger } from '../config/logger';

// Reject unknown filter fields, and strip $-operators from user-supplied query filters
// so a value like { "$ne": null } can't be smuggled into a query (NoSQL injection).
mongoose.set('strictQuery', true);
mongoose.set('sanitizeFilter', true);

let listenersAttached = false;

function attachConnectionListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;

  const connection = mongoose.connection;
  connection.on('connected', () => logger.info({ dbName: connection.name }, 'db.connected'));
  connection.on('reconnected', () => logger.info('db.reconnected'));
  connection.on('disconnected', () => logger.warn('db.disconnected'));
  connection.on('error', (err: Error) => logger.error({ err }, 'db.error'));
}

/** Opens the MongoDB connection. The URI is never logged because it contains credentials. */
export async function connect(uri: string): Promise<void> {
  attachConnectionListeners();
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
}

export async function disconnect(): Promise<void> {
  await mongoose.disconnect();
}

export function isDbConnected(): boolean {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}
