import { useCallback, useRef, useState, type ReactElement } from 'react';
import { Icon, type IconName } from '../common/Icon';
import { Popover } from '../common/Popover';
import styles from './NoteMenu.module.css';

export type NoteMenuItem = { label: string; icon: IconName; onSelect: () => void };

type Props = {
  items: NoteMenuItem[];
  noteName: string;
  buttonClassName?: string;
};

/** The "More" button (⋮) and its menu: actions that don't need a button of their own. */
export function NoteMenu({ items, noteName, buttonClassName }: Props): ReactElement {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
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
        {items.map((item) => (
          <button
            key={item.label}
            type="button"
            role="menuitem"
            className={styles.item}
            onClick={() => {
              setOpen(false);
              buttonRef.current?.focus();
              item.onSelect();
            }}
          >
            <Icon name={item.icon} size={18} />
            {item.label}
          </button>
        ))}
      </Popover>
    </>
  );
}
