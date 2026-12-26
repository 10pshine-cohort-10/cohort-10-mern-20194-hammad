import type { Label } from '../types/models';

/** Matches the server: case is ignored, and "Week 2" comes before "Week 10". */
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

export const MAX_LABEL_NAME_LENGTH = 50;

/** A copy sorted by name. */
export function sortLabels(labels: readonly Label[]): Label[] {
  return [...labels].sort((a, b) => collator.compare(a.name, b.name));
}

/** The label with this name, whatever its case ("work" finds "Work"). */
export function findLabelByName(labels: readonly Label[], name: string): Label | undefined {
  const wanted = name.trim();
  return labels.find((label) => collator.compare(label.name, wanted) === 0);
}
