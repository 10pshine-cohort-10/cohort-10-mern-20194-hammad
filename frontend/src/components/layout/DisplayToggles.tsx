import type { ReactElement } from 'react';
import { useTheme } from '../../hooks/useTheme';
import type { Theme } from '../../types/models';
import { Icon, type IconName } from '../common/Icon';
import styles from './Topbar.module.css';

const THEME_ICONS: Record<Theme, IconName> = { light: 'sun', dark: 'moon', system: 'monitor' };

/** The topbar buttons for notes as a grid or a list, and for the light, dark or system theme. */
export function DisplayToggles(): ReactElement {
  const { theme, upcomingTheme, viewMode, setTheme, setViewMode } = useTheme();
  const themeLabel = `Theme: ${theme}. Switch to ${upcomingTheme}`;
  const otherView = viewMode === 'grid' ? 'list' : 'grid';
  const viewLabel = `Show notes as a ${otherView}`;

  return (
    <div className={styles.toggles}>
      <button
        type="button"
        className={`${styles.iconButton} ${styles.viewToggle}`}
        onClick={() => setViewMode(otherView)}
        aria-label={viewLabel}
        title={viewLabel}
      >
        <Icon name={otherView} />
      </button>
      <button
        type="button"
        className={styles.iconButton}
        onClick={() => setTheme(upcomingTheme)}
        aria-label={themeLabel}
        title={themeLabel}
      >
        <Icon name={THEME_ICONS[theme]} />
      </button>
    </div>
  );
}
