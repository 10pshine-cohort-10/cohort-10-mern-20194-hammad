import { useEffect, type ReactElement } from 'react';
import { NavLink } from 'react-router';
import { Icon, type IconName } from '../common/Icon';
import styles from './Sidebar.module.css';

/** Sidebar links. Later steps add Reminders and labels. */
const LINKS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Notes', icon: 'notes' },
  { to: '/archive', label: 'Archive', icon: 'archive' },
  { to: '/trash', label: 'Trash', icon: 'trash' },
];

export const SIDEBAR_ID = 'app-sidebar';

type Props = {
  /** Desktop: icons only. */
  collapsed: boolean;
  /** Mobile: shown as a drawer over the page. */
  drawerOpen: boolean;
  onCloseDrawer: () => void;
};

export function Sidebar({ collapsed, drawerOpen, onCloseDrawer }: Props): ReactElement {
  // Esc closes the mobile drawer.
  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onCloseDrawer();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen, onCloseDrawer]);

  const classes = [
    styles.sidebar,
    collapsed ? styles.collapsed : '',
    drawerOpen ? styles.open : '',
  ].join(' ');

  return (
    <>
      {drawerOpen && (
        <div
          className={styles.backdrop}
          onClick={onCloseDrawer}
          aria-hidden="true"
          data-testid="drawer-backdrop"
        />
      )}
      <nav id={SIDEBAR_ID} className={classes} aria-label="Main">
        <ul className={styles.list}>
          {LINKS.map(({ to, label, icon }) => (
            <li key={to}>
              <NavLink
                to={to}
                // Notes stays lit only on the dashboard; Archive also while a note is open.
                end={to === '/'}
                className={({ isActive }) => `${styles.link} ${isActive ? styles.active : ''}`}
                title={collapsed ? label : undefined}
                // Following a link closes the mobile drawer.
                onClick={onCloseDrawer}
              >
                <Icon name={icon} />
                <span className={styles.label}>{label}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
