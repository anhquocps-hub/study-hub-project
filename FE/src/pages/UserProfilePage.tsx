import { Link, Navigate, useLocation, useParams } from 'react-router';
import { useAuth } from '../features/auth';
import { FriendActions } from '../features/friends';
import { InviteButton } from '../features/posts';
import { ReportButton } from '../features/reports';
import { ProfileSkeleton, ProfileView, useProfile } from '../features/profiles';
import { ButtonLink, ErrorState, IconArrowLeft, IconUserSearch } from '../shared/ui';
import styles from './ProfilePage.module.css';
import { ProfileTabs } from './ProfileTabs';

export function UserProfilePage() {
  const { userId = '' } = useParams();
  const { user } = useAuth();
  const { state, retry } = useProfile(userId);
  const location = useLocation();

  // Mở hồ sơ của chính mình qua /users/:id thì chuyển về /profile/me để có nút chỉnh sửa
  if (user && userId === user.id) return <Navigate to={{ pathname: '/profile/me', search: location.search }} replace />;

  return (
    <main className={styles.page}>
      <Link to="/" className={styles.back}>
        <IconArrowLeft size={16} /> Trang chủ
      </Link>
      {state.status === 'loading' && <ProfileSkeleton />}
      {state.status === 'error' &&
        (state.httpStatus === 404 ? (
          <ErrorState
            icon={<IconUserSearch size={24} />}
            title="Không tìm thấy người dùng"
            message="Tài khoản này không tồn tại hoặc đường dẫn đã bị thay đổi."
            action={
              <ButtonLink to="/" variant="secondary">
                Về trang chủ
              </ButtonLink>
            }
          />
        ) : (
          <ErrorState title="Không tải được hồ sơ" message={state.message} onRetry={retry} />
        ))}
      {state.status === 'success' && (
        <>
          <div className={styles.inviteRow}>
            <InviteButton invitee={{ id: state.data.userId, fullName: state.data.fullName }} viewerId={user?.id ?? null} />
            {user && user.id !== state.data.userId && (
              <FriendActions user={{ id: state.data.userId, fullName: state.data.fullName }} />
            )}
            {user && user.id !== state.data.userId && (
              <ReportButton target={{ type: 'USER', id: state.data.userId, name: state.data.fullName }} />
            )}
          </div>
          <ProfileView profile={state.data} isOwner={false}>
            <ProfileTabs profile={state.data} isOwner={false} />
          </ProfileView>
        </>
      )}
    </main>
  );
}
