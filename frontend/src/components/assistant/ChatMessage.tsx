import type { ReactElement } from 'react';
import { Link } from 'react-router';
import type { AssistantAction } from '../../api/ai.api';
import type { ChatEntry } from '../../hooks/useAssistant';
import { ASSISTANT_PATH, VIEW_PATHS } from '../../utils/noteViews';
import { Icon, type IconName } from '../common/Icon';
import styles from './Assistant.module.css';

const ICONS: Record<string, IconName> = {
  create_note: 'plus',
  set_reminder: 'bell',
  add_labels: 'label',
  archive_note: 'archive',
  unarchive_note: 'unarchive',
  trash_note: 'trash',
};

/** The note, opened over the conversation; one in the trash can only be restored there. */
const pathOf = ({ tool, noteId }: AssistantAction): string =>
  tool === 'trash_note' ? VIEW_PATHS.trash : `${ASSISTANT_PATH}/notes/${noteId}`;

type Props = { entry: ChatEntry };

/** One message, as plain text, with links to the notes that were changed for it. */
export function ChatMessage({ entry }: Props): ReactElement {
  const { role, content, actions } = entry;
  return (
    <div className={`${styles.message} ${role === 'user' ? styles.fromUser : styles.fromAi}`}>
      <span className="visually-hidden">{role === 'user' ? 'You:' : 'Assistant:'}</span>
      <p className={styles.text}>{content}</p>
      {actions.length > 0 && (
        <ul className={styles.actions} aria-label="Changes made">
          {actions.map((action, index) => (
            <li key={index}>
              <Link to={pathOf(action)} className={styles.action}>
                <Icon name={ICONS[action.tool] ?? 'check'} size={16} />
                <span>{action.summary}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
