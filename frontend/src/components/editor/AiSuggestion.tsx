import type { ReactElement } from 'react';
import type { LabelSuggestion } from '../../api/ai.api';
import { sanitizeHtml } from '../../utils/sanitizeHtml';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import styles from './AiAssist.module.css';

export type Suggestion =
  | { kind: 'title'; title: string }
  /** `source` is the text it corrects. */
  | { kind: 'grammar'; content: string; source: string }
  | { kind: 'labels'; labels: LabelSuggestion[] };

const HEADINGS: Record<Suggestion['kind'], string> = {
  title: 'Suggested title',
  grammar: 'Corrected text',
  labels: 'Suggested labels',
};

type Props = {
  suggestion: Suggestion;
  /** The text was edited after the AI read it: accepting would undo those edits. */
  outdated: boolean;
  /** A label is being added. */
  adding: boolean;
  onTitle: (title: string) => void;
  onContent: (html: string) => void;
  onLabel: (label: LabelSuggestion) => void;
  onDismiss: () => void;
};

/** What the AI answered, to accept or discard. */
export function AiSuggestion({
  suggestion,
  outdated,
  adding,
  onTitle,
  onContent,
  onLabel,
  onDismiss,
}: Props): ReactElement {
  const heading = HEADINGS[suggestion.kind];
  return (
    <section className={styles.panel} aria-label={heading}>
      {/* Announces the answer; the spinner's text was announced before it. */}
      <p className={styles.heading} role="status">
        {heading}
      </p>
      {suggestion.kind === 'title' && <p className={styles.title}>{suggestion.title}</p>}
      {suggestion.kind === 'grammar' && (
        <div
          className={styles.preview}
          // Longer texts scroll: without this, not with the keyboard in every browser.
          tabIndex={0} // NOSONAR
          role="group"
          aria-label="Preview"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(suggestion.content) }}
        />
      )}
      {suggestion.kind === 'labels' && (
        <ul className={styles.labels}>
          {suggestion.labels.map((label) => (
            <li key={label.name}>
              <button
                type="button"
                className={styles.chip}
                disabled={adding}
                onClick={() => onLabel(label)}
                aria-label={`Add label ${label.name}${label.id ? '' : ' (new)'}`}
              >
                <Icon name="plus" size={14} />
                <span className={styles.chipName}>{label.name}</span>
                {!label.id && <span className={styles.new}>new</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {outdated && (
        <p className={styles.outdated} role="status">
          You changed the note after this check. Discard it and check again.
        </p>
      )}
      <div className={styles.actions}>
        <Button variant="secondary" size="sm" onClick={onDismiss}>
          {suggestion.kind === 'labels' ? 'Close' : 'Discard'}
        </Button>
        {suggestion.kind === 'title' && (
          <Button size="sm" onClick={() => onTitle(suggestion.title)}>
            Use title
          </Button>
        )}
        {suggestion.kind === 'grammar' && (
          <Button size="sm" disabled={outdated} onClick={() => onContent(suggestion.content)}>
            Accept
          </Button>
        )}
      </div>
    </section>
  );
}
