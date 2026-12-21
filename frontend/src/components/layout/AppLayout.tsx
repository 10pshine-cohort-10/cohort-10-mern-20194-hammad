import { useCallback, useMemo, useState, type ReactElement } from 'react';
import { Outlet, useLocation, useSearchParams } from 'react-router';
import { NotesProvider } from '../../context/NotesContext';
import { parseNotesQuery } from '../../utils/notesQuery';
import { viewOfPath } from '../../utils/noteViews';
import styles from './AppLayout.module.css';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';

/** Below this width the sidebar is a drawer over the page. Keep in step with the CSS. */
export const MOBILE_QUERY = '(max-width: 767px)';

function isMobileWidth(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(MOBILE_QUERY).matches;
}

/**
 * The signed-in shell: topbar, sidebar and the page. On desktop the menu button collapses the
 * sidebar to icons; on mobile it opens the sidebar as a drawer.
 */
export function AppLayout(): ReactElement {
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [params] = useSearchParams();
  const search = params.toString();
  // The page picks the view (/archive, /trash); the URL's query string narrows it.
  const view = viewOfPath(useLocation().pathname);
  const query = useMemo(() => {
    const parsed = parseNotesQuery(new URLSearchParams(search));
    return view === 'active' ? parsed : { ...parsed, view };
  }, [search, view]);

  const toggleMenu = useCallback(() => {
    if (isMobileWidth()) setDrawerOpen((open) => !open);
    else setCollapsed((value) => !value);
  }, []);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);

  return (
    <NotesProvider query={query}>
      <div className={styles.shell}>
        <a className={styles.skipLink} href="#main">
          Skip to content
        </a>
        <Topbar
          onToggleMenu={toggleMenu}
          menuExpanded={isMobileWidth() ? drawerOpen : !collapsed}
        />
        <div className={styles.body}>
          <Sidebar collapsed={collapsed} drawerOpen={drawerOpen} onCloseDrawer={closeDrawer} />
          <main id="main" className={styles.main} tabIndex={-1}>
            <Outlet />
          </main>
        </div>
      </div>
    </NotesProvider>
  );
}
