// Public API của feature admin (khu quản trị F12: thống kê, báo cáo, kiểm duyệt bài, cộng đồng).
export { adminApi } from './api';
export { AdminDashboard } from './components/AdminDashboard';
export { CommunityManager } from './components/CommunityManager';
export { PostModeration } from './components/PostModeration';
export { ReportQueue } from './components/ReportQueue';
export { notifyAdminChanged } from './hooks/admin-refresh';
export { useAdminStats } from './hooks/useAdminStats';
export type { AdminStats, AdminUserActivity } from './model/admin-schemas';
