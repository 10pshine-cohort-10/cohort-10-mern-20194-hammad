import { notesApi } from '../api/notes.api';
import type { Note } from '../types/models';

export function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong';
}

/** Moving a note out of the current list: the request, and what to say about it. */
export interface MoveOut {
  request: (id: string) => Promise<unknown>;
  done: string;
  failed: string;
  /** Offers Undo; resolves to the note as it is back where it was. */
  undo?: (id: string) => Promise<Note>;
}

export const MOVES = {
  archive: {
    request: notesApi.archive,
    done: 'Note archived',
    failed: 'Could not archive the note.',
    undo: notesApi.unarchive,
  },
  unarchive: {
    request: notesApi.unarchive,
    done: 'Note unarchived',
    failed: 'Could not unarchive the note.',
    undo: notesApi.archive,
  },
  trash: {
    request: notesApi.remove,
    done: 'Note moved to trash',
    failed: 'Could not delete the note.',
    undo: notesApi.restore,
  },
  restore: {
    request: notesApi.restore,
    done: 'Note restored',
    failed: 'Could not restore the note.',
  },
  deleteForever: {
    request: notesApi.deleteForever,
    done: 'Note deleted forever',
    failed: 'Could not delete the note.',
  },
} satisfies Record<string, MoveOut>;
