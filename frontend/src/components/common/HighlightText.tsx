import { useMemo, type ReactElement } from 'react';
import styles from './HighlightText.module.css';

type Props = {
  text: string;
  /** The search; each of its words is marked wherever it appears in the text. */
  query?: string | undefined;
};

/** Splits the text so that every odd part is a match. */
export function splitMatches(text: string, query: string | undefined): string[] {
  const words = (query ?? '').replaceAll('"', ' ').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [text];
  const pattern = words
    // Longer words first, so "note" doesn't stop "notebook" from being marked whole.
    .sort((a, b) => b.length - a.length)
    .map((word) => word.replace(/[\\^$.*+?()[\]{}|]/g, String.raw`\$&`))
    .join('|');
  return text.split(new RegExp(`(${pattern})`, 'gi'));
}

export function HighlightText({ text, query }: Props): ReactElement {
  const parts = useMemo(() => splitMatches(text, query), [text, query]);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className={styles.match}>
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  );
}
