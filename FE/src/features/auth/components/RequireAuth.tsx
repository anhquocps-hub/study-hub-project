import { Navigate, Outlet, useLocation } from 'react-router';
import { AppLoader } from '../../../components/feedback/AppLoader';
import { ErrorState } from '../../../shared/ui';
import { useAuth } from '../model/useAuth';
import { ONBOARDING_ENABLED } from '../utils/onboarding';

/**
 * Bọc các trang cần đăng nhập. Khách bị chuyển về /login, kèm địa chỉ đang muốn vào để quay lại sau.
 * Mở trang mà chưa hỏi được BE (mất mạng, BE lỗi) thì báo lỗi tại chỗ kèm nút thử lại, vì phiên có thể vẫn còn.
 * Hồ sơ chưa có trường + ngành thì phải qua /onboarding trước (trang hồ sơ vẫn vào được).
 */
export function RequireAuth() {
  const { user, isRestoring, restoreError, retryRestore } = useAuth();
  const location = useLocation();

  if (isRestoring) return <AppLoader />;
  if (!user && restoreError) {
    return (
      <main className="tw:mx-auto tw:grid tw:min-h-dvh tw:max-w-xl tw:content-center tw:p-4">
        <ErrorState title="Chưa tải được trang" message={restoreError} onRetry={retryRestore} />
      </main>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }
  const { pathname } = location;
  if (ONBOARDING_ENABLED && !user.profileCompleted && pathname !== '/onboarding' && !pathname.startsWith('/profile')) {
    return <Navigate to="/onboarding" replace />;
  }
  return <Outlet />;
}
