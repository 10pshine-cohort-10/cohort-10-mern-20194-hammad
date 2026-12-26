import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import styles from './Modal.module.css';

type Props = {
  open: boolean;
  /** Called on Esc, the close button or a backdrop click. */
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Buttons shown at the bottom (e.g. Cancel and Save). */
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Hide the title visually (it is still read by screen readers). */
  hideTitle?: boolean;
  /** A note colour for the dialog's background (see global.css). */
  noteColor?: string;
  /** Shortcuts: gets the keys pressed in this dialog, but not in one opened from it. */
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
};

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

function focusableIn(container: HTMLElement): HTMLElement[] {
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE));
}

/**
 * An accessible dialog: role="dialog" + aria-modal, labelled by its title, closes on Esc,
 * keeps Tab focus inside, and returns focus to whatever was focused before it opened.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  size = 'md',
  hideTitle = false,
  noteColor,
  onKeyDown,
}: Props): ReactElement | null {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    if (dialog) {
      // An element marked data-autofocus wins; otherwise the first focusable one.
      const preferred = dialog.querySelector<HTMLElement>('[data-autofocus]');
      (preferred ?? focusableIn(dialog)[0] ?? dialog).focus();
    }

    // Stop the page behind the dialog from scrolling.
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = overflow;
      previouslyFocused?.focus();
    };
  }, [open]);

  if (!open) return null;

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.currentTarget.contains(event.target as Node)) onKeyDown?.(event);
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab' || !dialogRef.current) return;

    const focusable = focusableIn(dialogRef.current);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function handleBackdropMouseDown(event: MouseEvent<HTMLDivElement>): void {
    // Only a press that starts on the backdrop itself closes the dialog.
    if (event.target === event.currentTarget) onClose();
  }

  return createPortal(
    <div className={styles.backdrop} role="presentation" onMouseDown={handleBackdropMouseDown}>
      <div
        ref={dialogRef}
        className={`${styles.dialog} ${styles[size]}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={handleKeyDown}
        data-note-color={noteColor}
      >
        <header className={styles.header}>
          <h2 id={titleId} className={hideTitle ? 'visually-hidden' : styles.title}>
            {title}
          </h2>
          <button
            type="button"
            className={styles.close}
            onClick={onClose}
            aria-label="Close dialog"
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
              <path
                d="M6 6l12 12M18 6L6 18"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </header>
        <div className={styles.body}>{children}</div>
        {footer !== undefined && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}
