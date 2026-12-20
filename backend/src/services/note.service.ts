import type { NoteContentData, NoteRepository } from '../repositories/note.repository';
import type { NoteRecord, Page } from '../types/note';
import { BadRequestError, NotFoundError } from '../utils/AppError';
import { htmlToText } from '../utils/htmlToText';
import { sanitizeNoteHtml } from '../utils/sanitize';
import type { CreateNoteBody, ListNotesQuery, UpdateNoteBody } from '../validators/note.schemas';

export interface NoteService {
  list(userId: string, query: ListNotesQuery): Promise<Page<NoteRecord>>;
  get(userId: string, noteId: string): Promise<NoteRecord>;
  create(userId: string, input: CreateNoteBody): Promise<NoteRecord>;
  update(userId: string, noteId: string, input: UpdateNoteBody): Promise<NoteRecord>;
  delete(userId: string, noteId: string): Promise<void>;
}

export interface NoteServiceDeps {
  notes: NoteRepository;
}

/** Same answer for "doesn't exist" and "belongs to someone else", so ids can't be probed. */
function noteNotFound(): NotFoundError {
  return new NotFoundError('Note not found', 'NOTE_NOT_FOUND');
}

function emptyNote(): BadRequestError {
  return new BadRequestError('A note needs a title or some content', 'NOTE_EMPTY', [
    { field: 'title', location: 'body', message: 'Add a title or some content' },
  ]);
}

/** Sanitizes the HTML and derives its plain text. */
function prepareContent(html: string): Pick<NoteContentData, 'content' | 'contentText'> {
  const content = sanitizeNoteHtml(html);
  return { content, contentText: htmlToText(content) };
}

function isEmpty(title: string, contentText: string): boolean {
  return title.trim() === '' && contentText.trim() === '';
}

export function createNoteService({ notes }: NoteServiceDeps): NoteService {
  return {
    async list(userId, query) {
      const { items, total } = await notes.findAllByUser(userId, query);
      return { items, page: query.page, limit: query.limit, total };
    },

    async get(userId, noteId) {
      const note = await notes.findByIdForUser(noteId, userId);
      if (!note) throw noteNotFound();
      return note;
    },

    async create(userId, { title, content }) {
      const prepared = prepareContent(content);
      if (isEmpty(title, prepared.contentText)) throw emptyNote();
      return notes.create(userId, { title, ...prepared });
    },

    async update(userId, noteId, { title, content }) {
      const existing = await notes.findByIdForUser(noteId, userId);
      if (!existing) throw noteNotFound();

      const update: Partial<NoteContentData> = {
        ...(title !== undefined && { title }),
        ...(content !== undefined && prepareContent(content)),
      };
      const nextTitle = update.title ?? existing.title;
      const nextText = update.contentText ?? existing.contentText;
      if (isEmpty(nextTitle, nextText)) throw emptyNote();

      // The note could be deleted between the read and the write.
      const updated = await notes.updateForUser(noteId, userId, update);
      if (!updated) throw noteNotFound();
      return updated;
    },

    async delete(userId, noteId) {
      // Hard delete for now; step 15 moves notes to the trash instead.
      if (!(await notes.deleteForUser(noteId, userId))) throw noteNotFound();
    },
  };
}
