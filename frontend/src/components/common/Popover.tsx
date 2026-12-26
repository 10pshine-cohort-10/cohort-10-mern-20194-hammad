import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { createPortal } from 'react-dom';
import styles from './Popover.module.css';

type Props = {
  open: boolean;
  /** The button that opened it: the popover sits below it and gives focus back to it. */
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  children: ReactNode;
  role?: 'menu' | 'group' | 'dialog';
  label: string;
  /**
   * Tab moves between the panel's own controls (a form inside it) instead of closing it.
   * Without it, Tab closes the panel like Esc (a menu or a palette).
   */
  trapFocus?: boolean;
};

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), a[href]';

const GAP = 6;

/**
 * A small floating panel next to a button. It is rendered in <body>, so a card's overflow or
 * transform can't clip or cover it. Esc, a click outside, scrolling or resizing close it.
 */
export function Popover({
  open,
  anchorRef,
  onClose,
  children,
  role = 'group',
  label,
  trapFocus = false,
}: Props): ReactElement | null {
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);

  // Below the anchor, kept inside the window.
  useLayoutEffect(() => {
    if (!open) return;
    const anchor = anchorRef.current?.getBoundingClientRect();
    const panel = panelRef.current?.getBoundingClientRect();
    if (!anchor) return;
    const width = panel?.width ?? 0;
    const height = panel?.height ?? 0;
    const left = Math.max(GAP, Math.min(anchor.left, window.innerWidth - width - GAP));
    const below = anchor.bottom + GAP;
    const top = below + height > window.innerHeight ? anchor.top - height - GAP : below;
    setPosition({ top: Math.max(GAP, top), left });
  }, [open, anchorRef]);

  // Until it has a position it is hidden, and browsers don't focus hidden elements.
  const visible = open && position !== null;
  useEffect(() => {
    if (!visible) return;
    // A field marked data-autofocus, else the chosen option, else the first button.
    const panel = panelRef.current;
    (
      panel?.querySelector<HTMLElement>('[data-autofocus]') ??
      panel?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      panel?.querySelector<HTMLElement>('button')
    )?.focus();
  }, [visible]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent): void => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !anchorRef.current?.contains(target)) onClose();
    };
    const onResize = (): void => onClose();
    // The page scrolled away from the anchor; scrolling a list inside the panel is fine.
    const onScroll = (event: Event): void => {
      if (event.target instanceof Node && panelRef.current?.contains(event.target)) return;
      onClose();
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open, anchorRef, onClose]);

  if (!open) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    // The panel is outside a dialog's DOM: keep a dialog around it from handling these keys.
    if (event.key === 'Tab' && trapFocus) {
      event.stopPropagation();
      const focusable = [...(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
      return;
    }
    if (event.key === 'Escape' || event.key === 'Tab') {
      if (event.key === 'Escape') event.preventDefault();
      event.stopPropagation();
      onClose();
      anchorRef.current?.focus();
    }
  };

  return createPortal(
    <div
      ref={panelRef}
      role={role}
      aria-label={label}
      className={styles.popover}
      style={position ?? { visibility: 'hidden' }}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>,
    document.body,
  );
}
