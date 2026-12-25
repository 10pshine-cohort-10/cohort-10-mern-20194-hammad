import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
} from 'react';
import { Icon, type IconName } from '../common/Icon';
import { Popover } from '../common/Popover';
import styles from './NoteMenu.module.css';

export type NoteMenuItem = { label: string; icon: IconName; onSelect: () => void };

const STEPS: Record<string, (index: number, count: number) => number> = {
  ArrowDown: (index, count) => (index + 1) % count,
  ArrowUp: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_index, count) => count - 1,
};

/** Arrow keys, Home and End move between the menu's items. */
function moveFocus(event: KeyboardEvent<HTMLButtonElement>): void {
  const step = STEPS[event.key];
  const items =
    event.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="menuitem"]');
  if (!step || !items || items.length === 0) return;
  event.preventDefault();
  const index = [...items].indexOf(event.currentTarget);
  items[step(index, items.length)]?.focus();
}

/** The buttons of a menu, inside a Popover with role="menu". */
export function MenuItems({
  items,
  onChoose,
}: {
  items: NoteMenuItem[];
  /** Runs before the chosen item's own action: closes the menu. */
  onChoose: () => void;
}): ReactElement {
  return (
    <>
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          role="menuitem"
          className={styles.item}
          onKeyDown={moveFocus}
          onClick={() => {
            onChoose();
            item.onSelect();
          }}
        >
          <Icon name={item.icon} size={18} />
          {item.label}
        </button>
      ))}
    </>
  );
}

type Props = {
  items: NoteMenuItem[];
  noteName: string;
  buttonClassName?: string;
  /** The "More" button, for a panel that opens from a menu item next to it. */
  buttonRef?: RefObject<HTMLButtonElement | null>;
};

/** The "More" button (⋮) and its menu: actions that don't need a button of their own. */
export function NoteMenu({
  items,
  noteName,
  buttonClassName,
  buttonRef: givenRef,
}: Props): ReactElement {
  const [open, setOpen] = useState(false);
  const ownRef = useRef<HTMLButtonElement>(null);
  const buttonRef = givenRef ?? ownRef;
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={buttonClassName}
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More actions: ${noteName}`}
        title="More"
      >
        <Icon name="more" size={18} />
      </button>
      <Popover open={open} anchorRef={buttonRef} onClose={close} role="menu" label="More actions">
        <MenuItems
          items={items}
          onChoose={() => {
            setOpen(false);
            buttonRef.current?.focus();
          }}
        />
      </Popover>
    </>
  );
}
