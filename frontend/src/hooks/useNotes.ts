import { useContext } from 'react';
import { NotesContext, type NotesContextValue } from '../context/NotesContext';

/** The user's notes and the actions on them. */
export function useNotes(): NotesContextValue {
  const notes = useContext(NotesContext);
  if (!notes) throw new Error('useNotes must be used inside <NotesProvider>');
  return notes;
}
