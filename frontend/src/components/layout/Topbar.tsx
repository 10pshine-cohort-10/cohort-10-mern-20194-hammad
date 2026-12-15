import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { Icon } from '../common/Icon';
import { Logo } from '../common/Logo';
import { SIDEBAR_ID } from './Sidebar';
import styles from './Topbar.module.css';
import { UserMenu } from './UserMenu';

type Props = {
  onToggleMenu: () => void;
  /** Whether the sidebar is currently showing its labels (desktop) or open (mobile). */
  menuExpanded: boolean;
};

export function Topbar({ onToggleMenu, menuExpanded }: Props): ReactElement {
  return (
    <header className={styles.topbar}>
      <button
        type="button"
        className={styles.iconButton}
        onClick={onToggleMenu}
        aria-label="Main menu"
        aria-controls={SIDEBAR_ID}
        aria-expanded={menuExpanded}
      >
        <Icon name="menu" />
      </button>

      <Link to="/" className={styles.home} aria-label="Inkwell home">
        <Logo size={32} />
      </Link>

      {/* Search arrives in step 14; the box is here so the layout doesn't shift then. */}
      <div className={styles.search}>
        <Icon name="search" size={18} className={styles.searchIcon} />
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search (coming soon)"
          aria-label="Search notes (coming soon)"
          disabled
        />
      </div>

      <UserMenu />
    </header>
  );
}
