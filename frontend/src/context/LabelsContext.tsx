import {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from 'react';
import { labelsApi } from '../api/labels.api';
import { useNotes } from '../hooks/useNotes';
import type { Label } from '../types/models';
import { sortLabels } from '../utils/labels';

export type LabelsStatus = 'loading' | 'ready' | 'error';

export interface LabelsContextValue {
  /** Sorted by name. */
  labels: Label[];
  status: LabelsStatus;
  reload: () => void;
  /* The changes below reject with the API's error (e.g. 409 LABEL_EXISTS) for the caller to show. */
  createLabel: (name: string) => Promise<Label>;
  /** Also shows the new name on the loaded notes. */
  renameLabel: (id: string, name: string) => Promise<Label>;
  /** Also takes the label off the loaded notes. */
  deleteLabel: (id: string) => Promise<void>;
}

export const LabelsContext = createContext<LabelsContextValue | null>(null);

/** The logged-in user's labels. Mounted inside NotesProvider, whose notes show the labels. */
export function LabelsProvider({ children }: { children: ReactNode }): ReactElement {
  const { renameLabelInNotes, removeLabelFromNotes } = useNotes();
  const [labels, setLabels] = useState<Label[]>([]);
  const [status, setStatus] = useState<LabelsStatus>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    labelsApi
      .list()
      .then((list) => {
        if (!active) return;
        setLabels(sortLabels(list));
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    setStatus('loading');
    setAttempt((count) => count + 1);
  }, []);

  const createLabel = useCallback(async (name: string) => {
    const label = await labelsApi.create(name);
    setLabels((current) => sortLabels([...current.filter((l) => l.id !== label.id), label]));
    return label;
  }, []);

  const renameLabel = useCallback(
    async (id: string, name: string) => {
      const label = await labelsApi.rename(id, name);
      setLabels((current) => sortLabels(current.map((l) => (l.id === id ? label : l))));
      renameLabelInNotes(label);
      return label;
    },
    [renameLabelInNotes],
  );

  const deleteLabel = useCallback(
    async (id: string) => {
      await labelsApi.remove(id);
      setLabels((current) => current.filter((label) => label.id !== id));
      removeLabelFromNotes(id);
    },
    [removeLabelFromNotes],
  );

  const value = useMemo<LabelsContextValue>(
    () => ({ labels, status, reload, createLabel, renameLabel, deleteLabel }),
    [labels, status, reload, createLabel, renameLabel, deleteLabel],
  );

  return <LabelsContext.Provider value={value}>{children}</LabelsContext.Provider>;
}
