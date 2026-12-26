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

export interface AssistantMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Something the assistant changed. */
export interface AssistantAction {
  tool: string;
  noteId: string;
  /** For the user: 'Archived "Trip"'. */
  summary: string;
}

export interface AssistantAnswer {
  reply: string;
  actions: AssistantAction[];
}

/** Longer than the 15 seconds the server gives the AI. */
const config = { timeout: 20_000 };

/** It may ask the AI five times for one answer. */
const assistantConfig = { timeout: 90_000 };

/** Writing help takes the editor's HTML, saved or not, and changes nothing; the assistant may. */
export const aiApi = {
  title: async (content: string): Promise<string> =>
    (await api.ask<{ title: string }>('/ai/title', { content }, config)).title,

  grammar: async (content: string): Promise<GrammarSuggestion> =>
    api.ask<GrammarSuggestion>('/ai/grammar', { content }, config),

  tags: async (input: TagsInput): Promise<LabelSuggestion[]> =>
    (await api.ask<{ labels: LabelSuggestion[] }>('/ai/tags', input, config)).labels,

  /** Answers the last of these messages. The server doesn't keep the conversation. */
  assistant: (messages: AssistantMessage[], timeZone: string): Promise<AssistantAnswer> =>
    api.post<AssistantAnswer>('/ai/assistant', { messages, timeZone }, assistantConfig),
};
