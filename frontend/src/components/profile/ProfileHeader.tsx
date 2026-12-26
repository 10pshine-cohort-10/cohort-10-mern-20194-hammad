import { useEffect, useRef, useState, type ReactElement } from 'react';
import type { User } from '../../types/models';
import { formatLongDate } from '../../utils/formatDate';
import { Avatar } from '../common/Avatar';
import { Button } from '../common/Button';
import { Icon } from '../common/Icon';
import { AvatarButtons } from './AvatarButtons';
import styles from './Profile.module.css';
import { ProfileNameForm } from './ProfileNameForm';

type Props = { user: User };

/** Picture or initials, name (editable in place), email and when the account was created. */
export function ProfileHeader({ user }: Props): ReactElement {
  const [editing, setEditing] = useState(false);
  const detailsRef = useRef<HTMLDivElement>(null);
  const wasEditing = useRef(false);

  // The form (and the focus in it) goes away when editing ends: return focus to "Edit name".
  useEffect(() => {
    if (wasEditing.current && !editing) detailsRef.current?.querySelector('button')?.focus();
    wasEditing.current = editing;
  }, [editing]);

  return (
    <section className={`${styles.card} ${styles.header}`} aria-label="Your details">
      <div className={styles.avatar} aria-hidden="true">
        <Avatar user={user} />
      </div>
      <div className={styles.details} ref={detailsRef}>
        {editing ? (
          <ProfileNameForm name={user.name} onDone={() => setEditing(false)} />
        ) : (
          <div className={styles.nameRow}>
            <h2 className={styles.name}>{user.name}</h2>
            <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
              Edit name
            </Button>
          </div>
        )}
        <p className={styles.email}>
          {user.email}{' '}
          <span className={user.isVerified ? styles.verified : styles.unverified}>
            {user.isVerified && <Icon name="check" size={12} />}
            {user.isVerified ? 'Verified' : 'Not verified'}
          </span>
        </p>
        <p className={styles.muted}>
          Member since <time dateTime={user.createdAt}>{formatLongDate(user.createdAt)}</time>
        </p>
        <AvatarButtons hasPicture={user.avatarUrl !== null} />
      </div>
    </section>
  );
}
