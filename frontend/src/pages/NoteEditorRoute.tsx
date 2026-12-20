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

/**
 * /notes/new and /notes/:id: the editor over the dashboard. The URL survives a refresh: if the
 * note isn't among the loaded ones it is fetched; a missing note goes back to the dashboard.
 */
export function NoteEditorRoute(): ReactElement | null {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  // Closing keeps the dashboard's search and filters.
  const { search } = useLocation();
  const toast = useToast();
  const { notes, status } = useNotes();
  const [fetched, setFetched] = useState<Note | null>(null);

  const loaded = id ? notes.find((note) => note.id === id) : undefined;
  const close = (): void => {
    void navigate({ pathname: '/', search });
  };

  // Not in the list (e.g. after a refresh, or beyond the loaded pages): ask the API.
  const needsFetch = Boolean(id) && !loaded && status !== 'loading' && fetched?.id !== id;
  useEffect(() => {
    if (!needsFetch || !id) return undefined;
    let active = true;
    notesApi
      .get(id)
      .then((note) => {
        if (active) setFetched(note);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const missing = err instanceof ApiRequestError && [400, 404].includes(err.status);
        toast.error(
          missing ? 'That note doesn’t exist or was deleted.' : 'Could not open the note.',
        );
        void navigate({ pathname: '/', search }, { replace: true });
      });
    return () => {
      active = false;
    };
  }, [needsFetch, id, navigate, search, toast]);

  if (!id) return <NoteEditorModal key="new" note={null} onClose={close} />;

  const note = loaded ?? (fetched?.id === id ? fetched : null);
  if (!note) {
    return (
      <Modal open onClose={close} title="Opening note" hideTitle size="sm">
        <Spinner size="lg" label="Opening note" />
      </Modal>
    );
  }
  return <NoteEditorModal key={note.id} note={note} onClose={close} />;
}
