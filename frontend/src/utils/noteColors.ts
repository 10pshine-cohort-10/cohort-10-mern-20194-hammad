import type { NoteColor } from '../types/models';
import { NOTE_COLORS } from './notesQuery';

const NAMES: Record<NoteColor, string> = {
  default: 'No colour',
  red: 'Red',
  orange: 'Orange',
  yellow: 'Yellow',
  green: 'Green',
  teal: 'Teal',
  blue: 'Blue',
  purple: 'Purple',
  pink: 'Pink',
  brown: 'Brown',
  gray: 'Grey',
};

/** The palette in display order, with a name for each colour. */
export const COLOR_CHOICES: readonly { color: NoteColor; name: string }[] = NOTE_COLORS.map(
  (color) => ({ color, name: NAMES[color] }),
);

export function colorName(color: NoteColor): string {
  return NAMES[color];
}
