import { useState, type ReactElement } from 'react';
import { Button } from '../components/common/Button';
import { Icon } from '../components/common/Icon';
import { ChangePasswordForm } from '../components/profile/ChangePasswordForm';
import { DataSection } from '../components/profile/DataSection';
import { DeleteAccountDialog } from '../components/profile/DeleteAccountDialog';
import cards from '../components/profile/Profile.module.css';
import { ProfileHeader } from '../components/profile/ProfileHeader';
import { StatsCards } from '../components/profile/StatsCards';
import { useAuth } from '../hooks/useAuth';
import styles from './ProfilePage.module.css';

/** Spec Screen 4: the user's details, stats, password and account deletion. */
export function ProfilePage(): ReactElement | null {
  const { user, logout } = useAuth();
  const [deleting, setDeleting] = useState(false);
  /** Goes up to load the stats again. */
  const [statsVersion, setStatsVersion] = useState(0);

  // ProtectedRoute only renders this with a user.
  if (!user) return null;

  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <h1 className={styles.title}>Profile</h1>
        <Button
          variant="secondary"
          icon={<Icon name="logout" size={18} />}
          onClick={() => void logout()}
        >
          Log out
        </Button>
      </div>

      <ProfileHeader user={user} />
      <StatsCards key={statsVersion} />
      <DataSection onImported={() => setStatsVersion((version) => version + 1)} />
      <ChangePasswordForm />

      <section className={`${cards.card} ${cards.danger}`} aria-labelledby="danger-heading">
        <h2 id="danger-heading" className={cards.heading}>
          Danger zone
        </h2>
        <p>Deleting your account also deletes all your notes. This can’t be undone.</p>
        <div className={cards.actions}>
          <Button variant="danger" onClick={() => setDeleting(true)}>
            Delete my account
          </Button>
        </div>
      </section>

      {deleting && <DeleteAccountDialog email={user.email} onClose={() => setDeleting(false)} />}
    </div>
  );
}
