import type { Label } from '../types/models';
import { api } from './client';

interface LabelPayload {
  label: Label;
}

const labelUrl = (id: string): string => `/labels/${encodeURIComponent(id)}`;

/** The logged-in user's labels. A note's labels are set with notesApi.setLabels. */
export const labelsApi = {
  /** Sorted by name. */
  list: async (): Promise<Label[]> => (await api.get<{ labels: Label[] }>('/labels')).labels,

  create: async (name: string): Promise<Label> =>
    (await api.post<LabelPayload>('/labels', { name })).label,

  rename: async (id: string, name: string): Promise<Label> =>
    (await api.patch<LabelPayload>(labelUrl(id), { name })).label,

  /** Also takes the label off every note; resolves to how many notes changed. */
  remove: async (id: string): Promise<number> =>
    (await api.delete<{ notesUpdated: number }>(labelUrl(id))).notesUpdated,
};
