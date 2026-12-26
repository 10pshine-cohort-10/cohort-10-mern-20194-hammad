import type { Label } from '../types/models';
import { api } from './client';

/** A label for a note. One the user doesn't have yet has no id, and isn't created. */
export interface LabelSuggestion {
  id: string | null;
  name: string;
}

export interface GrammarSuggestion {
  content: string;
  /** False when there was nothing to correct. */
  changed: boolean;
}

export interface TagsInput {
  title: string;
  content: string;
  labelIds: Label['id'][];
}

/** Longer than the 15 seconds the server gives the AI. */
const config = { timeout: 20_000 };

/** Writing help. The content is the editor's HTML, saved or not; nothing is changed. */
export const aiApi = {
  title: async (content: string): Promise<string> =>
    (await api.ask<{ title: string }>('/ai/title', { content }, config)).title,

  grammar: async (content: string): Promise<GrammarSuggestion> =>
    api.ask<GrammarSuggestion>('/ai/grammar', { content }, config),

  tags: async (input: TagsInput): Promise<LabelSuggestion[]> =>
    (await api.ask<{ labels: LabelSuggestion[] }>('/ai/tags', input, config)).labels,
};
