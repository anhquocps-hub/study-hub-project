import { Link } from 'react-router';
import { useAuth } from '../features/auth';
import { ProfileForm, ProfileFormSkeleton, useProfile } from '../features/profiles';
import { ErrorState, IconArrowLeft, IconBook } from '../shared/ui';
import styles from './ProfilePage.module.css';

export function EditProfilePage() {
  const { user } = useAuth();
  const { state, retry } = useProfile('me');

  return (
    <main className={styles.page}>
      <div className={styles.topLinks}>
        <Link to="/profile/me" className={styles.back}>
          <IconArrowLeft size={16} /> Hồ sơ của tôi
        </Link>
        <Link to="/onboarding" className={styles.back}>
          <IconBook size={16} /> Cập nhật môn đang học
        </Link>
      </div>
      {state.status === 'loading' && <ProfileFormSkeleton />}
      {state.status === 'error' && <ErrorState title="Không tải được hồ sơ" message={state.message} onRetry={retry} />}
      {state.status === 'success' && (
        <ProfileForm profile={state.data} email={user?.email ?? ''} isOnboarding={!user?.profileCompleted} />
      )}
    </main>
  );
}
