import { useState, type ReactElement } from 'react';
import type { User } from '../../types/models';
import { initials } from '../../utils/initials';
import styles from './Avatar.module.css';

type Props = { user: Pick<User, 'name' | 'avatarUrl'> | null };

/** The user's picture, or their initials without one. Fills the circle it is put in. */
export function Avatar({ user }: Props): ReactElement {
  const [failed, setFailed] = useState<string | null>(null);
  const url = user?.avatarUrl;
  if (!url || failed === url) return <>{initials(user?.name ?? '')}</>;
  return <img src={url} alt="" className={styles.picture} onError={() => setFailed(url)} />;
}
