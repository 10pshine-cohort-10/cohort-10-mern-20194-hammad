import { MAX_LABELS_PER_USER } from '../models/label.model';
import type { LabelRepository } from '../repositories/label.repository';
import type { NoteRepository } from '../repositories/note.repository';
import type { LabelRecord } from '../types/label';
import { ConflictError, NotFoundError } from '../utils/AppError';

export interface LabelService {
  list(userId: string): Promise<LabelRecord[]>;
  create(userId: string, name: string): Promise<LabelRecord>;
  rename(userId: string, labelId: string, name: string): Promise<LabelRecord>;
  /** Deletes the label and takes it off the user's notes; returns how many notes changed. */
  remove(userId: string, labelId: string): Promise<number>;
}

export interface LabelServiceDeps {
  labels: LabelRepository;
  notes: Pick<NoteRepository, 'removeLabelFromAll'>;
}

/** Same answer for "doesn't exist" and "belongs to someone else", so ids can't be probed. */
function labelNotFound(): NotFoundError {
  return new NotFoundError('Label not found', 'LABEL_NOT_FOUND');
}

export function createLabelService({ labels, notes }: LabelServiceDeps): LabelService {
  return {
    list: (userId) => labels.findAllByUser(userId),

    async create(userId, name) {
      // Two requests at once could both pass this check; the limit is there to stop runaway
      // clients, so one label over it doesn't matter.
      if ((await labels.countByUser(userId)) >= MAX_LABELS_PER_USER) {
        throw new ConflictError(
          `You can have at most ${MAX_LABELS_PER_USER} labels`,
          'LABEL_LIMIT_REACHED',
        );
      }
      return labels.create(userId, name);
    },

    async rename(userId, labelId, name) {
      const label = await labels.renameForUser(labelId, userId, name);
      if (!label) throw labelNotFound();
      return label;
    },

    async remove(userId, labelId) {
      if (!(await labels.deleteForUser(labelId, userId))) throw labelNotFound();
      // After the label is gone: if this fails, notes keep an id that no longer resolves to a
      // label, which note responses leave out.
      return notes.removeLabelFromAll(userId, labelId);
    },
  };
}
