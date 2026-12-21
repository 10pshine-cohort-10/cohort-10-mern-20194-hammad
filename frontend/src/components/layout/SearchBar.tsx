import { useEffect, useState, type KeyboardEvent, type ReactElement } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useDebounce } from '../../hooks/useDebounce';
import { MAX_SEARCH_LENGTH, parseNotesQuery, withParams } from '../../utils/notesQuery';
import { listPathOf } from '../../utils/noteViews';
import { Icon } from '../common/Icon';
import styles from './SearchBar.module.css';

export const SEARCH_DELAY_MS = 300;

/**
 * Searches the notes while the user types. The search lives in the URL (?q=), so it survives a
 * refresh, can be shared and works with Back. It searches the list on screen (notes, archive or
 * trash); from another page it opens the dashboard.
 */
export function SearchBar(): ReactElement {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const params = new URLSearchParams(search);
  const urlQuery = parseNotesQuery(params).q ?? '';

  const [text, setText] = useState(urlQuery);
  // The last search this box put in the URL, and the last one seen there.
  const [sent, setSent] = useState(urlQuery);
  const [seen, setSeen] = useState(urlQuery);

  // The URL changed some other way (Back, the Notes link, "Clear search"): follow it. Our own
  // changes are skipped, or they would undo letters typed in the meantime.
  if (urlQuery !== seen) {
    setSeen(urlQuery);
    if (urlQuery !== sent) {
      setSent(urlQuery);
      setText(urlQuery);
    }
  }

  const apply = (value: string): void => {
    const q = value.trim();
    if (q === urlQuery) return;
    setSent(q);
    const listPath = listPathOf(pathname);
    const next = withParams(listPath ? params : new URLSearchParams(), { q });
    // Refining a search replaces it, so Back leaves the search instead of replaying the typing.
    void navigate(
      { pathname: listPath ?? '/', search: next.toString() },
      { replace: urlQuery !== '' },
    );
  };
  const debounced = useDebounce(apply, SEARCH_DELAY_MS);

  // A change from elsewhere also drops a search that was about to be applied.
  const { cancel } = debounced;
  useEffect(() => {
    if (text === urlQuery) cancel();
  }, [text, urlQuery, cancel]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter') {
      cancel();
      apply(text);
    } else if (event.key === 'Escape' && text) {
      event.preventDefault();
      cancel();
      setText('');
      apply('');
    }
  };

  return (
    <div role="search" className={styles.search}>
      <Icon name="search" size={18} className={styles.icon} />
      <input
        type="search"
        className={styles.input}
        placeholder="Search notes"
        aria-label="Search notes"
        maxLength={MAX_SEARCH_LENGTH}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          debounced.run(event.target.value);
        }}
        onKeyDown={onKeyDown}
      />
    </div>
  );
}
