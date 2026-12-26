import type { LabelRecord } from './label';
import type { NoteRecord } from './note';

/**
 * What the server tells a user's open tabs over Socket.IO, by event name. The frontend's copy
 * is frontend/src/types/realtime.ts.
 */
export interface RealtimeEvents {
  /** Also a copy. */
  'note:created': { note: NoteRecord };
  /** Any change that keeps the note: edits, colour, pin, archive, labels, items, reminder. */
  'note:updated': { note: NoteRecord };
  /** Moved to the trash, or (permanent) deleted for good. */
  'note:deleted': { noteId: string; permanent: boolean };
  /** Taken out of the trash. */
  'note:restored': { note: NoteRecord };
  'notes:reordered': { items: { id: string; position: number }[] };
  /** Many notes at once (an import, an emptied trash): load the list again. */
  'notes:changed': Record<string, never>;
  'label:changed':
    { action: 'created' | 'renamed'; label: LabelRecord } | { action: 'deleted'; labelId: string };
  /** The user confirmed their email address, probably in another tab. */
  'user:verified': Record<string, never>;
  /** The client asks GET /notes/reminders/due for what to show. */
  'reminder:due': { noteId: string };
}

export type RealtimeEvent = keyof RealtimeEvents;

/** Sent after the payload of every event. */
export interface RealtimeMeta {
  /** The tab whose request caused the event, which already shows the change; null if unknown. */
  clientId: string | null;
}
