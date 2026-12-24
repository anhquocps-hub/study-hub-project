import { request } from '../../../services/http-client';
import { adminStatsSchema, adminUserActivitySchema, type AdminUserActivity } from '../../admin/model/admin-schemas';
import {
  beUserDetailSchema,
  userListResponseSchema,
  userPatchResultSchema,
  withEmptyExtras,
  type AdminUserDetail,
  type DirectoryStats,
  type ProfileImageKind,
  type UserListQuery,
  type UserListResult,
  type UserPatchResult,
  type UserRole,
  type UserStatus,
} from '../model/admin-user-schemas';

/** GET /users (chỉ ADMIN). Bỏ các tham số rỗng. */
export async function listUsers(query: UserListQuery, signal?: AbortSignal): Promise<UserListResult> {
  const params = new URLSearchParams({ page: String(query.page), limit: String(query.limit) });
  if (query.search.trim()) params.set('search', query.search.trim());
  if (query.role) params.set('role', query.role);
  if (query.status) params.set('status', query.status);
  if (query.universityId) params.set('universityId', query.universityId);

  const data = userListResponseSchema.parse(await request(`/users?${params.toString()}`, { signal }));
  return { items: data.items.map(withEmptyExtras), pagination: data.pagination };
}

const SPACE_ROLE_LABELS = { OWNER: 'Trưởng nhóm', MODERATOR: 'Điều phối', MEMBER: 'Thành viên' } as const;

const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh' });

/** Đổi GET /admin/users/:id/activity (F12) sang các khối của ngăn chi tiết. */
export function toDetailActivity(activity: AdminUserActivity): Pick<AdminUserDetail, 'stats' | 'spaces' | 'recentPosts'> {
  return {
    stats: activity.stats,
    spaces: activity.spaces.map((space) => ({
      id: space.id,
      name: space.name,
      role: SPACE_ROLE_LABELS[space.role],
      members: space.memberCount,
      tag: space.status === 'ACTIVE' ? 'Đang hoạt động' : 'Đã đóng',
    })),
    recentPosts: activity.recentPosts.map((post) => ({
      id: post.id,
      title: post.title,
      excerpt: post.excerpt,
      at: shortDate(post.createdAt),
      likes: post.likeCount,
      comments: post.commentCount,
      status: post.removed ? 'Đã gỡ' : 'Đang hiển thị',
    })),
  };
}

/** GET /users/:id cộng GET /admin/users/:id/activity. Avatar, khóa và kỹ năng lấy từ hồ sơ; xác minh chưa có API nên để null. */
export async function getUserById(id: string, signal?: AbortSignal): Promise<AdminUserDetail> {
  const path = encodeURIComponent(id);
  const [detail, activity] = await Promise.all([
    request(`/users/${path}`, { signal }),
    request(`/admin/users/${path}/activity`, { signal }),
  ]);
  const { profile, ...user } = beUserDetailSchema.parse(detail);
  return {
    ...withEmptyExtras(user),
    avatarUrl: profile?.avatarUrl ?? null,
    coverUrl: profile?.coverUrl ?? null,
    cohort: profile?.cohort ?? null,
    skills: profile?.skills?.length ? profile.skills.map((skill) => skill.name) : null,
    verification: null,
    ...toDetailActivity(adminUserActivitySchema.parse(activity)),
  };
}

/** PATCH /users/:id/status (chỉ ADMIN). `durationDays` chỉ đi cùng BANNED: tạm khóa (BR-F12-15). */
export async function updateUserStatus(id: string, status: UserStatus, durationDays?: number): Promise<UserPatchResult> {
  const data = await request(`/users/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify(durationDays === undefined ? { status } : { status, durationDays }),
  });
  return userPatchResultSchema.parse(data);
}

/** DELETE /admin/users/:id/avatar|cover: gỡ ảnh hồ sơ vi phạm (BR-F12-20). */
export async function removeProfileImage(id: string, kind: ProfileImageKind): Promise<void> {
  await request(`/admin/users/${encodeURIComponent(id)}/${kind}`, { method: 'DELETE' });
}

/** PATCH /users/:id/role (chỉ ADMIN). */
export async function updateUserRole(id: string, role: UserRole): Promise<UserPatchResult> {
  const data = await request(`/users/${encodeURIComponent(id)}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
  return userPatchResultSchema.parse(data);
}

const percent = (part: number, total: number) => (total ? `${((part / total) * 100).toFixed(1).replace('.0', '')}%` : '0%');

/** GET /admin/stats (F12), lấy phần người dùng cho 5 ô thống kê. */
export async function getDirectoryStats(signal?: AbortSignal): Promise<DirectoryStats | null> {
  const { users } = adminStatsSchema.parse(await request('/admin/stats', { signal }));
  return {
    total: { value: users.total, delta: `+${users.new7d} tuần này` },
    online: { value: users.active7d, ratio: percent(users.active7d, users.total) },
    warned: { value: users.reported },
    banned: { value: users.banned, ratio: percent(users.banned, users.total) },
    staff: { value: users.admins },
  };
}
