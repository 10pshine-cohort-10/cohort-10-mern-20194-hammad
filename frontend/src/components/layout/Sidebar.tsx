import { useEffect, useState, type ReactElement } from 'react';
import { NavLink } from 'react-router';
import { useLabels } from '../../hooks/useLabels';
import { labelPath } from '../../utils/noteViews';
import { Icon, type IconName } from '../common/Icon';
import { EditLabelsModal } from '../labels/EditLabelsModal';
import styles from './Sidebar.module.css';

type SidebarLink = { to: string; label: string; icon: IconName };

/** Notes, Reminders and the assistant first, then the user's labels and "Edit labels", then Archive and Trash. */
const TOP: SidebarLink[] = [
  { to: '/', label: 'Notes', icon: 'notes' },
  { to: '/reminders', label: 'Reminders', icon: 'bell' },
  { to: '/assistant', label: 'Assistant', icon: 'sparkles' },
];
const PLACES: SidebarLink[] = [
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
  const { labels } = useLabels();
  const [editingLabels, setEditingLabels] = useState(false);
  const links: SidebarLink[] = [
    ...TOP,
    ...labels.map((label) => ({
      to: labelPath(label.id),
      label: label.name,
      icon: 'label' as const,
    })),
  ];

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

  const link = ({ to, label, icon }: SidebarLink): ReactElement => (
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
  );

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
          {links.map(link)}
          <li>
            <button
              type="button"
              className={styles.link}
              onClick={() => {
                onCloseDrawer();
                setEditingLabels(true);
              }}
              title={collapsed ? 'Edit labels' : undefined}
            >
              <Icon name="edit" />
              <span className={styles.label}>Edit labels</span>
            </button>
          </li>
          {PLACES.map(link)}
        </ul>
      </nav>
      {editingLabels && <EditLabelsModal open onClose={() => setEditingLabels(false)} />}
    </>
  );
}
