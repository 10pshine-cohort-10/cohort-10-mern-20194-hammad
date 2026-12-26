import { useCallback, useRef, useState, type ReactElement } from 'react';
import { aiApi, type LabelSuggestion } from '../../api/ai.api';
import { errorMessage } from '../../context/noteMoves';
import { useLabels } from '../../hooks/useLabels';
import { useNotes } from '../../hooks/useNotes';
import { useToast } from '../../hooks/useToast';
import type { Note } from '../../types/models';
import { findLabelByName } from '../../utils/labels';
import { Icon } from '../common/Icon';
import { Popover } from '../common/Popover';
import { Spinner } from '../common/Spinner';
import { MenuItems, type NoteMenuItem } from '../notes/NoteMenu';
import styles from './AiAssist.module.css';
import { AiSuggestion, type Suggestion } from './AiSuggestion';

type Props = {
  /** The note as saved, or null for a new one, which can't have labels yet. */
  note: Note | null;
  title: string;
  /** The text as it is in the editor now; a checklist's items as lines. */
  html: string;
  isChecklist: boolean;
  onTitle: (title: string) => void;
  onContent: (html: string) => void;
  /** Gets the saved note after a suggested label was added. */
  onNoteChange?: (note: Note) => void;
};

/**
 * The AI button of the editor and what it answers: a title, corrected text or labels. Nothing
 * in the note changes until the user accepts it.
 */
export function AiAssist({
  note,
  title,
  html,
  isChecklist,
  onTitle,
  onContent,
  onNoteChange,
}: Props): ReactElement {
  const { labels, createLabel } = useLabels();
  const { setNoteLabels } = useNotes();
  const toast = useToast();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  /** What the AI is doing, for the spinner. */
  const [task, setTask] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [adding, setAdding] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  const dismiss = (): void => {
    setSuggestion(null);
    buttonRef.current?.focus();
  };

  /** Asks the AI; null means there is nothing to suggest. */
  const ask = async (
    name: string,
    request: () => Promise<Suggestion | null>,
    nothing = '',
  ): Promise<void> => {
    setSuggestion(null);
    setTask(name);
    try {
      const answer = await request();
      if (answer) setSuggestion(answer);
      else toast.show(nothing, 'info');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setTask(null);
    }
  };

  const items: NoteMenuItem[] = [
    {
      label: 'Suggest a title',
      icon: 'edit',
      onSelect: () =>
        void ask('Thinking of a title…', async () => ({
          kind: 'title',
          title: await aiApi.title(html),
        })),
    },
  ];
  // Correcting a checklist as text would lose which items are ticked.
  if (!isChecklist) {
    items.push({
      label: 'Fix spelling and grammar',
      icon: 'check',
      onSelect: () =>
        void ask(
          'Checking your text…',
          async () => {
            const { content, changed } = await aiApi.grammar(html);
            return changed ? { kind: 'grammar', content, source: html } : null;
          },
          'No mistakes found',
        ),
    });
  }
  if (note) {
    items.push({
      label: 'Suggest labels',
      icon: 'label',
      onSelect: () =>
        void ask(
          'Thinking of labels…',
          async () => {
            const labelIds = note.labels.map((label) => label.id);
            const found = await aiApi.tags({ title, content: html, labelIds });
            return found.length > 0 ? { kind: 'labels', labels: found } : null;
          },
          'No labels to suggest for this note',
        ),
    });
  }

  const addLabel = async (wanted: LabelSuggestion): Promise<void> => {
    if (!note || adding) return;
    setAdding(true);
    try {
      // It may have been created since it was suggested.
      const label = findLabelByName(labels, wanted.name) ?? (await createLabel(wanted.name));
      const others = note.labels.filter((item) => item.id !== label.id);
      const saved = await setNoteLabels(note.id, [...others, label]);
      if (!saved) return;
      onNoteChange?.(saved);
      setSuggestion((current) => {
        if (current?.kind !== 'labels') return current;
        const left = current.labels.filter((item) => item.name !== wanted.name);
        return left.length > 0 ? { kind: 'labels', labels: left } : null;
      });
    } catch (err) {
      toast.error(`Could not add the label. ${errorMessage(err)}`);
    } finally {
      setAdding(false);
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={styles.button}
        onClick={() => setOpen((current) => !current)}
        disabled={task !== null}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="AI help"
        title="AI help"
      >
        <Icon name="sparkles" size={18} />
        <span>AI</span>
      </button>
      <Popover open={open} anchorRef={buttonRef} onClose={close} role="menu" label="AI help">
        <MenuItems
          items={items}
          onChoose={() => {
            setOpen(false);
            buttonRef.current?.focus();
          }}
        />
        <p className={styles.privacy}>
          Sends this note to Groq, an AI service. For labels, also your label names.
        </p>
      </Popover>
      {task && (
        <div className={styles.panel}>
          <p className={styles.task}>
            <Spinner size="sm" label={null} />
            <span role="status">{task}</span>
          </p>
        </div>
      )}
      {suggestion && (
        <AiSuggestion
          suggestion={suggestion}
          outdated={suggestion.kind === 'grammar' && (isChecklist || suggestion.source !== html)}
          adding={adding}
          onTitle={(next) => {
            onTitle(next);
            dismiss();
          }}
          onContent={(next) => {
            onContent(next);
            dismiss();
          }}
          onLabel={(label) => void addLabel(label)}
          onDismiss={dismiss}
        />
      )}
    </>
  );
}
