import type { ReactElement } from 'react';
import { Link, Outlet, useLocation, useNavigate, useParams } from 'react-router';
import { Button } from '../components/common/Button';
import { Icon } from '../components/common/Icon';
import { Spinner } from '../components/common/Spinner';
import { EmptyState } from '../components/notes/EmptyState';
import { FilterMenu } from '../components/notes/FilterMenu';
import { NotesList } from '../components/notes/NotesList';
import { useLabels } from '../hooks/useLabels';
import { labelPath } from '../utils/noteViews';
import styles from './DashboardPage.module.css';

/** /labels/:labelId: the notes with one label. A note created here gets the label. */
export function LabelPage(): ReactElement {
  const { labelId = '' } = useParams<{ labelId: string }>();
  const { labels, status } = useLabels();
  const navigate = useNavigate();
  const { search } = useLocation();
  const label = labels.find((item) => item.id === labelId);
  const base = labelPath(labelId);

  if (!label) {
    if (status === 'loading') return <Spinner size="lg" label="Loading label" />;
    return (
      <div className={styles.page}>
        <EmptyState
          title="Label not found"
          action={
            <Link to="/" className={styles.takeNote}>
              Back to your notes
            </Link>
          }
        >
          It may have been deleted on another device.
        </EmptyState>
      </div>
    );
  }

  const newNote = (): void => {
    void navigate({ pathname: `${base}/notes/new`, search });
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.heading}>{label.name}</h1>
        <div className={styles.actions}>
          <FilterMenu />
          <Button icon={<Icon name="plus" size={18} />} onClick={newNote}>
            New note
          </Button>
        </div>
      </div>

      <Link to={{ pathname: `${base}/notes/new`, search }} className={styles.takeNote}>
        Take a note…
      </Link>

      <NotesList
        view="active"
        label={labelId}
        empty={{
          title: 'No notes with this label yet',
          body: 'Give a note this label from its ⋮ menu, or take a note here: it gets the label.',
        }}
      />

      {/* The note editor (/labels/:labelId/notes/new, /labels/:labelId/notes/:id). */}
      <Outlet />
    </div>
  );
}
