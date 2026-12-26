import { useEffect, useRef, type ReactElement } from 'react';
import { Outlet } from 'react-router';
import { ChatInput } from '../components/assistant/ChatInput';
import { ChatMessage } from '../components/assistant/ChatMessage';
import { Button } from '../components/common/Button';
import { Spinner } from '../components/common/Spinner';
import { useAssistant } from '../hooks/useAssistant';
import styles from './AssistantPage.module.css';

const PROMPTS = [
  'What did I write about lately?',
  'Make a shopping list with milk, eggs and bread',
  'Which reminders do I have?',
  'How many notes do I have?',
];

/** /assistant: a chat that finds, creates and organizes the user's notes. */
export function AssistantPage(): ReactElement {
  const { entries, waiting, error, send, retry, clear } = useAssistant();
  const endRef = useRef<HTMLDivElement>(null);

  // Keep the newest message in view.
  useEffect(() => {
    if (entries.length > 0) endRef.current?.scrollIntoView({ block: 'end' });
  }, [entries, waiting, error]);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className={styles.heading}>Assistant</h1>
        {entries.length > 0 && (
          <Button variant="secondary" size="sm" onClick={clear} disabled={waiting}>
            New chat
          </Button>
        )}
      </div>

      {/* A log: screen readers announce what is added. */}
      <div className={styles.chat} role="log" aria-label="Conversation">
        {entries.length === 0 && (
          <div className={styles.welcome}>
            <p>
              I can search your notes, create notes and checklists, set reminders, add labels, and
              archive or trash notes.
            </p>
            <ul className={styles.prompts} aria-label="Examples">
              {PROMPTS.map((prompt) => (
                <li key={prompt}>
                  <button type="button" className={styles.prompt} onClick={() => send(prompt)}>
                    {prompt}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {entries.map((entry, index) => (
          <ChatMessage key={index} entry={entry} />
        ))}
        {waiting && (
          <p className={styles.waiting}>
            <Spinner size="sm" label={null} />
            <span>Working on it…</span>
          </p>
        )}
        {error && (
          <div className={styles.error} role="alert">
            <p>{error}</p>
            <Button variant="secondary" size="sm" onClick={retry}>
              Try again
            </Button>
          </div>
        )}
        <div ref={endRef} className={styles.end} />
      </div>

      <div className={styles.footer}>
        <ChatInput waiting={waiting} onSend={send} />
        <p className={styles.privacy}>
          Your messages and the notes it looks at are sent to Groq, an AI service. It can make
          mistakes.
        </p>
      </div>

      {/* The note editor (/assistant/notes/:id), over the conversation. */}
      <Outlet />
    </div>
  );
}
