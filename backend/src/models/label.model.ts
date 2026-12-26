import { model, Schema, type Model, type Types } from 'mongoose';

export const MAX_LABEL_NAME_LENGTH = 50;
/** How many labels one user may have. */
export const MAX_LABELS_PER_USER = 100;

/**
 * Label names are compared without case or accents: "Work" and "work" are the same label.
 * Used by the unique index, and by queries that sort names.
 */
export const LABEL_NAME_COLLATION = { locale: 'en', strength: 2 } as const;

export interface ILabel {
  user: Types.ObjectId;
  name: string;
  createdAt: Date;
  updatedAt: Date;
}

/** A label as returned by .lean() or toObject(). */
export type LeanLabel = ILabel & { _id: Types.ObjectId };

export type LabelModel = Model<ILabel>;

const labelSchema = new Schema<ILabel, LabelModel>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: MAX_LABEL_NAME_LENGTH,
    },
  },
  { timestamps: true },
);

// One label of each name per user, whatever the case. It also serves "the user's labels".
labelSchema.index({ user: 1, name: 1 }, { unique: true, collation: LABEL_NAME_COLLATION });

export const Label = model<ILabel, LabelModel>('Label', labelSchema);
