import { useState } from 'react';
import { aiApi, type AssistantAction, type AssistantMessage } from '../api/ai.api';
import { errorMessage } from '../context/noteMoves';
import { useLabels } from './useLabels';
import { useNotes } from './useNotes';

/** The server's limits for a request. */
export const MAX_MESSAGE_LENGTH = 2000;
const MAX_MESSAGES = 10;

export interface ChatEntry extends AssistantMessage {
  /** What the assistant changed for this answer. */
  actions: AssistantAction[];
}

export interface Assistant {
  entries: ChatEntry[];
  /** An answer is on its way. */
  waiting: boolean;
  /** Why the last message got no answer. */
  error: string | null;
  send: (text: string) => void;
  /** Asks again after an error. */
  retry: () => void;
  clear: () => void;
}

/** A conversation with the assistant. It lives as long as the page is open; nothing stores it. */
export function useAssistant(): Assistant {
  const { reload: reloadNotes } = useNotes();
  const { reload: reloadLabels } = useLabels();
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async (conversation: ChatEntry[]): Promise<void> => {
    setWaiting(true);
    setError(null);
    let changed = true;
    try {
      const messages = conversation
        .slice(-MAX_MESSAGES)
        .map(({ role, content }) => ({ role, content: content.slice(0, MAX_MESSAGE_LENGTH) }));
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      const { reply, actions } = await aiApi.assistant(messages, timeZone);
      changed = actions.length > 0;
      setEntries([...conversation, { role: 'assistant', content: reply, actions }]);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setWaiting(false);
      // This tab ignores live events of its own requests. After an error, something may have
      // been changed without us hearing about it.
      if (changed) {
        reloadNotes();
        reloadLabels();
      }
    }
  };

  return {
    entries,
    waiting,
    error,
    send: (text) => {
      const content = text.trim();
      if (!content || waiting) return;
      const next: ChatEntry[] = [...entries, { role: 'user', content, actions: [] }];
      setEntries(next);
      void ask(next);
    },
    retry: () => {
      if (!waiting && entries.length > 0) void ask(entries);
    },
    clear: () => {
      setEntries([]);
      setError(null);
    },
  };
}
