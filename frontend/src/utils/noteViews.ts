/**
 * Where notes are kept: the dashboard, the archive or the trash; or the ones with a reminder.
 * Matches the API's ?view=.
 */
export type NoteView = 'active' | 'archived' | 'trash' | 'reminders';

/** The page that lists each view. */
export const VIEW_PATHS: Record<NoteView, string> = {
  active: '/',
  archived: '/archive',
  trash: '/trash',
  reminders: '/reminders',
};

/** A label's page lists its notes. */
export const labelPath = (labelId: string): string => `/labels/${encodeURIComponent(labelId)}`;

const LABEL_PAGE = /^\/labels\/([^/]+)$/;

/**
 * The list page a path belongs to: "/archive/notes/1" is on "/archive", "/labels/7/notes/1" on
 * "/labels/7". Null for other pages.
 */
export function listPathOf(pathname: string): string | null {
  const base = pathname.replace(/\/notes\/[^/]+\/?$/, '').replace(/\/$/, '') || '/';
  return Object.values(VIEW_PATHS).includes(base) || LABEL_PAGE.test(base) ? base : null;
}

export const ASSISTANT_PATH = '/assistant';

/** Where closing the editor leads: the page it is open over. */
export function pageUnderEditor(pathname: string): string {
  if (pathname.startsWith(`${ASSISTANT_PATH}/`)) return ASSISTANT_PATH;
  return listPathOf(pathname) ?? '/';
}

/** The label whose page this is (also while one of its notes is open), if any. */
export function labelOfPath(pathname: string): string | undefined {
  const match = LABEL_PAGE.exec(listPathOf(pathname) ?? '');
  return match?.[1] ? decodeURIComponent(match[1]) : undefined;
}

/** The view a page shows; pages that aren't note lists show the active notes. */
export function viewOfPath(pathname: string): NoteView {
  const base = listPathOf(pathname);
  const found = (Object.keys(VIEW_PATHS) as NoteView[]).find((view) => VIEW_PATHS[view] === base);
  return found ?? 'active';
}
