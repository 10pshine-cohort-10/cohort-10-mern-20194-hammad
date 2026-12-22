import { useEffect, useState, type ReactElement } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { notesApi } from '../api/notes.api';
import { ApiRequestError } from '../api/client';
import { Modal } from '../components/common/Modal';
import { Spinner } from '../components/common/Spinner';
import { NoteEditorModal } from '../components/editor/NoteEditorModal';
import { useNotes } from '../hooks/useNotes';
import { useToast } from '../hooks/useToast';
import type { Note } from '../types/models';
import { listPathOf } from '../utils/noteViews';

/**
 * /notes/new, /notes/:id and /archive/notes/:id: the editor over its list. The URL survives a
 * refresh: if the note isn't among the loaded ones it is fetched; a missing note goes back to
 * the list, and a note in the trash to the trash (it can't be edited there).
 */
export function NoteEditorRoute(): ReactElement | null {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  // Closing keeps the dashboard's search and filters.
  const { pathname, search } = useLocation();
  const listPath = listPathOf(pathname) ?? '/';
  const toast = useToast();
  const { notes, status } = useNotes();
  const [fetched, setFetched] = useState<Note | null>(null);

  const loaded = id ? notes.find((note) => note.id === id) : undefined;
  // A note that was in the list and left it (archived or trashed from the editor) is closing:
  // don't fetch it again.
  const [shownId, setShownId] = useState<string | null>(null);
  if (loaded && shownId !== id) setShownId(loaded.id);
  const movedAway = Boolean(id) && !loaded && shownId === id;
  const close = (): void => {
    void navigate({ pathname: listPath, search });
  };

  // Not in the list (e.g. after a refresh, or beyond the loaded pages): ask the API.
  const needsFetch =
    Boolean(id) && !loaded && !movedAway && status !== 'loading' && fetched?.id !== id;
  useEffect(() => {
    if (!needsFetch || !id) return undefined;
    let active = true;
    notesApi
      .get(id)
      .then((note) => {
        if (!active) return;
        if (note.trashedAt) {
          toast.error('That note is in the trash. Restore it to edit it.');
          void navigate('/trash', { replace: true });
          return;
        }
        setFetched(note);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const missing = err instanceof ApiRequestError && [400, 404].includes(err.status);
        toast.error(
          missing ? 'That note doesn’t exist or was deleted.' : 'Could not open the note.',
        );
        void navigate({ pathname: listPath, search }, { replace: true });
      });
    return () => {
      active = false;
    };
  }, [needsFetch, id, navigate, listPath, search, toast]);

  if (!id) return <NoteEditorModal key="new" note={null} onClose={close} />;
  if (movedAway) return null;

  const note = loaded ?? (fetched?.id === id ? fetched : null);
  if (!note) {
    return (
      <Modal open onClose={close} title="Opening note" hideTitle size="sm">
        <Spinner size="lg" label="Opening note" />
      </Modal>
    );
  }
  return (
    <NoteEditorModal
      key={note.id}
      note={note}
      onClose={close}
      // A fetched note isn't in the list, so the list's update doesn't reach it: keep the
      // saved copy here (a new colour shows at once).
      onNoteChange={(saved) =>
        setFetched((current) => (current?.id === saved.id ? saved : current))
      }
    />
  );
}
