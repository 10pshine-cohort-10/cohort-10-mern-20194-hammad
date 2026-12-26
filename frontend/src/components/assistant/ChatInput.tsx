import { useState, type FormEvent, type KeyboardEvent, type ReactElement } from 'react';
import { MAX_MESSAGE_LENGTH } from '../../hooks/useAssistant';
import { Button } from '../common/Button';
import styles from './Assistant.module.css';

type Props = {
  /** An answer is on its way: writing goes on, but sending has to wait. */
  waiting: boolean;
  onSend: (text: string) => void;
};

/** Where the user writes. Enter sends, Shift+Enter starts a new line. */
export function ChatInput({ waiting, onSend }: Props): ReactElement {
  const [text, setText] = useState('');

  const send = (): void => {
    if (waiting || !text.trim()) return;
    onSend(text);
    setText('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    // While composing (Japanese, for example), Enter picks a word.
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    send();
  };

  return (
    <form
      className={styles.form}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        send();
      }}
    >
      <textarea
        className={styles.input}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={onKeyDown}
        placeholder="Ask about your notes…"
        aria-label="Message to the assistant"
        maxLength={MAX_MESSAGE_LENGTH}
        rows={2}
      />
      <Button type="submit" disabled={waiting || !text.trim()}>
        Send
      </Button>
    </form>
  );
}
