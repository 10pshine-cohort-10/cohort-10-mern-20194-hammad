import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connect, disconnect } from '../../src/db/connect';

/**
 * The first run on a machine downloads a mongod binary (hundreds of MB on Windows) unless
 * it is already cached in node_modules/.cache/mongodb-memory-server: allow for it.
 */
const START_TIMEOUT_MS = 600_000;

let server: MongoMemoryServer | undefined;

export async function startMemoryDb(): Promise<void> {
  server = await MongoMemoryServer.create();
  await connect(server.getUri('inkwell-test'));
}

/** Empties every collection so each test starts from a clean database. */
export async function clearMemoryDb(): Promise<void> {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

export async function stopMemoryDb(): Promise<void> {
  await disconnect();
  await server?.stop();
  server = undefined;
}

/**
 * Call inside a describe block of an integration test: starts an in-memory MongoDB
 * before the tests, empties it after each test and stops it at the end.
 */
export function useMemoryDb(): void {
  before(async function (this: Mocha.Context) {
    this.timeout(START_TIMEOUT_MS);
    await startMemoryDb();
  });
  afterEach(clearMemoryDb);
  after(stopMemoryDb);
}
