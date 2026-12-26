import { Types } from 'mongoose';
import type { PopulatedLeanNote } from '../../src/repositories/note.repository';
import type { LeanUser } from '../../src/models/user.model';
import type { NoteRecord } from '../../src/types/note';
import type { UserRecord } from '../../src/types/user';

/**
 * Test data builders: valid defaults that a test overrides field by field.
 * Later steps add one per model (buildNote, buildLabel, ...).
 */

/** A fresh, valid ObjectId string. */
export function newId(): string {
  return new Types.ObjectId().toHexString();
}

/** A unique email address, so tests never collide on the unique index. */
export function uniqueEmail(prefix = 'user'): string {
  return `${prefix}.${newId()}@example.test`;
}

/** Valid registration input. The password meets the rules (letter + number, 8+ chars). */
export function buildRegisterInput(
  overrides: Partial<{ name: string; email: string; password: string }> = {},
): { name: string; email: string; password: string } {
  return { name: 'Ada Lovelace', email: uniqueEmail(), password: 'notes4ever', ...overrides };
}

/** A user as the repository returns it. */
export function buildUserRecord(overrides: Partial<UserRecord> = {}): UserRecord {
  const now = new Date('2027-01-01T00:00:00.000Z');
  return {
    id: newId(),
    name: 'Ada Lovelace',
    email: uniqueEmail(),
    avatarUrl: null,
    preferences: { theme: 'system', viewMode: 'grid' },
    isVerified: false,
    tokenVersion: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** A user as Mongoose's .lean() returns it (with _id and the password hash). */
export function buildLeanUser(overrides: Partial<LeanUser> = {}): LeanUser {
  const now = new Date('2027-01-01T00:00:00.000Z');
  return {
    _id: new Types.ObjectId(),
    name: 'Ada Lovelace',
    email: uniqueEmail(),
    passwordHash: '$2b$12$hashhashhashhashhashhu',
    preferences: { theme: 'system', viewMode: 'grid' },
    isVerified: false,
    tokenVersion: 0,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** A note as Mongoose's .lean() returns it, with its labels populated. */
export function buildLeanNote(overrides: Partial<PopulatedLeanNote> = {}): PopulatedLeanNote {
  const now = new Date('2027-01-01T00:00:00.000Z');
  return {
    _id: new Types.ObjectId(),
    user: new Types.ObjectId(),
    title: 'Shopping list',
    content: '<p>Milk and <strong>bread</strong></p>',
    contentText: 'Milk and bread',
    type: 'text',
    checklist: [],
    color: 'default',
    labels: [],
    isPinned: false,
    isArchived: false,
    trashedAt: null,
    position: 0,
    reminderAt: null,
    reminderSentAt: null,
    attachments: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

/** A note as the repository returns it. */
export function buildNoteRecord(overrides: Partial<NoteRecord> = {}): NoteRecord {
  const now = new Date('2027-01-01T00:00:00.000Z');
  return {
    id: newId(),
    title: 'Shopping list',
    content: '<p>Milk and <strong>bread</strong></p>',
    contentText: 'Milk and bread',
    type: 'text',
    checklist: [],
    color: 'default',
    labels: [],
    isPinned: false,
    isArchived: false,
    trashedAt: null,
    position: 0,
    reminderAt: null,
    reminderSentAt: null,
    attachments: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}
