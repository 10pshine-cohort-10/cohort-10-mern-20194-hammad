import { Types } from 'mongoose';

/**
 * Test data builders. Each later step adds one per model (buildUser, buildNote, ...),
 * returning valid defaults that a test can override field by field.
 */

/** A fresh, valid ObjectId string. */
export function newId(): string {
  return new Types.ObjectId().toHexString();
}

/** A unique email address, so tests never collide on the unique index. */
export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}.${newId()}@example.test`;
}
