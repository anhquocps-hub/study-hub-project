import { createBrowserRouter, Navigate } from 'react-router';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { AdminCommunitiesPage } from '../../pages/AdminCommunitiesPage';
import { AdminDashboardPage } from '../../pages/AdminDashboardPage';
import { AdminPostsPage } from '../../pages/AdminPostsPage';
import { AdminReportsPage } from '../../pages/AdminReportsPage';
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
import { MessagesPage } from '../../pages/MessagesPage';
import { MyProfilePage } from '../../pages/MyProfilePage';
import { SchoolVerificationPage } from '../../pages/SchoolVerificationPage';
import { AdminUniversitiesPage } from '../../pages/AdminUniversitiesPage';
import { MyRequestsPage } from '../../pages/MyRequestsPage';
import { NotFoundPage } from '../../pages/NotFoundPage';
import { NotificationsPage } from '../../pages/NotificationsPage';
import { PostDetailPage } from '../../pages/PostDetailPage';
import { OnboardingPage } from '../../pages/OnboardingPage';
import { RegisterPage } from '../../pages/RegisterPage';
import { SpacesPage } from '../../pages/SpacesPage';
import { JoinSpacePage } from '../../pages/JoinSpacePage';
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
          // Bài đã lưu chuyển vào hồ sơ (tab Đã lưu); giữ /saved để link cũ vẫn mở được.
          { path: '/saved', element: <Navigate to="/profile/me?tab=saved" replace /> },
          { path: '/spaces', element: <SpacesPage /> },
          { path: '/join/:code', element: <JoinSpacePage /> },
          { path: '/notifications', element: <NotificationsPage /> },
          { path: '/messages', element: <MessagesPage /> },
          { path: '/messages/:conversationId', element: <MessagesPage /> },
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
              { path: '/admin', element: <Navigate to="/admin/overview" replace /> },
              { path: '/admin/overview', element: <AdminDashboardPage /> },
              { path: '/admin/communities', element: <AdminCommunitiesPage /> },
              { path: '/admin/posts', element: <AdminPostsPage /> },
              { path: '/admin/reports', element: <AdminReportsPage /> },
              { path: '/admin/users', element: <UserManagementPage /> },
              { path: '/admin/universities', element: <AdminUniversitiesPage /> },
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
          { path: '/profile/verify-school', element: <SchoolVerificationPage /> },
          { path: '/profile/edit', element: <EditProfilePage /> },
          { path: '/users/:userId', element: <UserProfilePage /> },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
