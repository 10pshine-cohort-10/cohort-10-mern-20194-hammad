/** Where notes are kept: the dashboard, the archive or the trash. Matches the API's ?view=. */
export type NoteView = 'active' | 'archived' | 'trash';

/** The page that lists each view. */
export const VIEW_PATHS: Record<NoteView, string> = {
  active: '/',
  archived: '/archive',
  trash: '/trash',
};

/** The list page a path belongs to: "/archive/notes/1" is on "/archive". Null for other pages. */
export function listPathOf(pathname: string): string | null {
  const base = pathname.replace(/\/notes\/[^/]+\/?$/, '').replace(/\/$/, '') || '/';
  return Object.values(VIEW_PATHS).includes(base) ? base : null;
}

/** The view a page shows; pages that aren't note lists show the active notes. */
export function viewOfPath(pathname: string): NoteView {
  const base = listPathOf(pathname);
  const found = (Object.keys(VIEW_PATHS) as NoteView[]).find((view) => VIEW_PATHS[view] === base);
  return found ?? 'active';
}
