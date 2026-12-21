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
  role?: 'menu' | 'group';
  label: string;
};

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

  useEffect(() => {
    if (!open) return undefined;
    // The chosen option if there is one, else the first.
    const panel = panelRef.current;
    (
      panel?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      panel?.querySelector<HTMLElement>('button')
    )?.focus();
    const onPointerDown = (event: MouseEvent): void => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !anchorRef.current?.contains(target)) onClose();
    };
    const onViewportChange = (): void => onClose();
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onViewportChange, true);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onViewportChange, true);
    };
  }, [open, anchorRef, onClose]);

  if (!open) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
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
