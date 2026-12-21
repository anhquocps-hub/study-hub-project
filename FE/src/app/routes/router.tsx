import { createBrowserRouter, Navigate } from 'react-router';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { AppLayout } from '../../components/layout/AppLayout';
import { StandaloneLayout } from '../../components/layout/StandaloneLayout';
import { GuestOnly, RequireAdmin, RequireAuth } from '../../features/auth';
import { ChatRoomPage } from '../../pages/ChatRoomPage';
import { CommunitiesPage } from '../../pages/CommunitiesPage';
import { CommunityPage } from '../../pages/CommunityPage';
import { EditProfilePage } from '../../pages/EditProfilePage';
import { FeedPage } from '../../pages/FeedPage';
import { ForgotPasswordPage } from '../../pages/ForgotPasswordPage';
import { LoginPage } from '../../pages/LoginPage';
import { MyProfilePage } from '../../pages/MyProfilePage';
import { MyRequestsPage } from '../../pages/MyRequestsPage';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { PostDetailPage } from '../../pages/PostDetailPage';
import { OnboardingPage } from '../../pages/OnboardingPage';
import { RegisterPage } from '../../pages/RegisterPage';
import { UserManagementPage } from '../../pages/UserManagementPage';
import { SearchPage } from '../../pages/SearchPage';
import { UserProfilePage } from '../../pages/UserProfilePage';

export const router = createBrowserRouter([
  {
    // Trang cho khách: đã đăng nhập thì GuestOnly tự chuyển đi.
    element: <GuestOnly />,
    children: [
      {
        element: <StandaloneLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/register', element: <RegisterPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
    ],
  },
  {
    // Trang cần đăng nhập: khách bị RequireAuth chuyển về /login.
    element: <RequireAuth />,
    children: [
      {
        // Khung có Header + thanh điều hướng trái (Figma).
        element: <AppLayout />,
        children: [
          { path: '/', element: <FeedPage /> },
          { path: '/posts/:postId', element: <PostDetailPage /> },
          { path: '/spaces/:roomId', element: <ChatRoomPage kind="SPACE" /> },
          { path: '/search', element: <SearchPage /> },
          { path: '/me/requests', element: <MyRequestsPage /> },
          { path: '/communities', element: <CommunitiesPage /> },
          { path: '/communities/:roomId', element: <CommunityPage /> },
        ],
      },
      {
        // Trang chỉ dành cho ADMIN: người dùng thường thấy trang 403.
        element: <RequireAdmin />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { path: '/admin', element: <Navigate to="/admin/users" replace /> },
              { path: '/admin/users', element: <UserManagementPage /> },
            ],
          },
        ],
      },
      {
        // Trang đứng riêng, không có Header chung
        element: <StandaloneLayout />,
        children: [
          { path: '/onboarding', element: <OnboardingPage /> },
          { path: '/profile/me', element: <MyProfilePage /> },
          { path: '/profile/edit', element: <EditProfilePage /> },
          { path: '/users/:userId', element: <UserProfilePage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
