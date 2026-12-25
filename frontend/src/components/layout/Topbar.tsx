import type { ReactElement } from 'react';
import { Link } from 'react-router';
import { Icon } from '../common/Icon';
import { Logo } from '../common/Logo';
import { DisplayToggles } from './DisplayToggles';
import { SearchBar } from './SearchBar';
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

      <SearchBar />

      <DisplayToggles />
      <UserMenu />
    </header>
  );
}
