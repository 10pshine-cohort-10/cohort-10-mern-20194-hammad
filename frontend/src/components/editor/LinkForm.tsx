import type { Editor } from '@tiptap/react';
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactElement,
} from 'react';
import { Button } from '../common/Button';
import { isAllowedLink, normalizeUrl } from '../../utils/links';
import styles from './EditorToolbar.module.css';

type Props = {
  editor: Editor;
  onClose: () => void;
};

/** An inline row under the toolbar for adding, changing or removing the link at the cursor. */
export function LinkForm({ editor, onClose }: Props): ReactElement {
  const current = editor.getAttributes('link') as { href?: string };
  const [value, setValue] = useState(current.href ?? '');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  // The row opens because the user asked for it, so moving focus here is expected.
  useEffect(() => inputRef.current?.focus(), []);

  const close = (): void => {
    onClose();
    editor.commands.focus();
  };

  const onSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const href = normalizeUrl(value);
    if (!isAllowedLink(href)) {
      setError('Enter a web address (https://…) or an email link (mailto:…)');
      return;
    }
    const chain = editor.chain().focus().extendMarkRange('link');
    if (editor.state.selection.empty && !current.href) {
      // Nothing selected: insert the address itself as the link text.
      chain
        .insertContent({ type: 'text', text: href, marks: [{ type: 'link', attrs: { href } }] })
        .run();
    } else {
      chain.setLink({ href }).run();
    }
    onClose();
  };

  const onRemove = (): void => {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    onClose();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLFormElement>): void => {
    if (event.key === 'Escape') {
      // Close only this row, not the whole editor dialog.
      event.stopPropagation();
      close();
    }
  };

  return (
    <form className={styles.linkForm} onSubmit={onSubmit} onKeyDown={onKeyDown} aria-label="Link">
      <input
        ref={inputRef}
        className={styles.linkInput}
        type="text"
        inputMode="url"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          setError(null);
        }}
        placeholder="https://example.com"
        aria-label="Link address"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? 'link-error' : undefined}
      />
      <Button type="submit" size="sm">
        Apply
      </Button>
      {current.href && (
        <Button size="sm" variant="ghost" onClick={onRemove}>
          Remove
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={close}>
        Cancel
      </Button>
      {error && (
        <p id="link-error" className={styles.linkError} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
