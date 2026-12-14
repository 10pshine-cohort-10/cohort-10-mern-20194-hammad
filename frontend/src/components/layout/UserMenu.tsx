import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { Icon } from '../common/Icon';
import styles from './UserMenu.module.css';

/** "Ada Lovelace" -> "AL"; one name -> its first letter. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/** The avatar button and its menu (Profile, Log out), following the WAI-ARIA menu button pattern. */
export function UserMenu(): ReactElement {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLUListElement>(null);

  const items = (): HTMLElement[] =>
    Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);

  // Focus the first item when the menu opens; close it on a click outside.
  useEffect(() => {
    if (!open) return undefined;
    items()[0]?.focus();
    const onPointerDown = (event: PointerEvent | MouseEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const close = (): void => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onMenuKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    const list = items();
    const index = list.indexOf(document.activeElement as HTMLElement);
    const move = (to: number): void => {
      event.preventDefault();
      list[(to + list.length) % list.length]?.focus();
    };
    if (event.key === 'ArrowDown') move(index + 1);
    else if (event.key === 'ArrowUp') move(index - 1);
    else if (event.key === 'Home') move(0);
    else if (event.key === 'End') move(list.length - 1);
    else if (event.key === 'Escape' || event.key === 'Tab') close();
  };

  const onLogout = (): void => {
    setOpen(false);
    void logout();
  };

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={styles.avatar}
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Account menu for ${user?.name ?? 'you'}`}
      >
        {initials(user?.name ?? '')}
      </button>

      {open && (
        <ul
          id={menuId}
          ref={menuRef}
          role="menu"
          aria-label="Account"
          className={styles.menu}
          onKeyDown={onMenuKeyDown}
        >
          <li role="none" className={styles.header}>
            <span className={styles.name}>{user?.name}</span>
            <span className={styles.email}>{user?.email}</span>
          </li>
          <li role="none">
            {/* The profile screen arrives in step 12. */}
            <button
              type="button"
              role="menuitem"
              className={styles.item}
              aria-disabled="true"
              tabIndex={-1}
              title="Coming soon"
            >
              <Icon name="user" size={18} />
              Profile <span className={styles.soon}>soon</span>
            </button>
          </li>
          <li role="none">
            <button
              type="button"
              role="menuitem"
              className={styles.item}
              tabIndex={-1}
              onClick={onLogout}
            >
              <Icon name="logout" size={18} />
              Log out
            </button>
          </li>
        </ul>
      )}
    </div>
  );
}
