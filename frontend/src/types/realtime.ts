import type { Label, Note } from './models';

/** What the server sends over Socket.IO (backend/src/types/realtime.ts). */
export interface RealtimeEvents {
  /** Also a copy. */
  'note:created': { note: Note };
  'note:updated': { note: Note };
  /** Moved to the trash, or (permanent) deleted for good. */
  'note:deleted': { noteId: string; permanent: boolean };
  /** Taken out of the trash. */
  'note:restored': { note: Note };
  'notes:reordered': { items: { id: string; position: number }[] };
  /** Many notes at once (an import, an emptied trash): load the list again. */
  'notes:changed': Record<string, never>;
  'label:changed':
    { action: 'created' | 'renamed'; label: Label } | { action: 'deleted'; labelId: string };
  /** The user confirmed their email address, probably in another tab. */
  'user:verified': Record<string, never>;
  'reminder:due': { noteId: string };
}

/** The server's events, and one from the connection itself. */
export interface AppEvents extends RealtimeEvents {
  /** Connected. `missed`: it was offline before, so events may have been lost. */
  connected: { missed: boolean };
}

export type AppEvent = keyof AppEvents;
