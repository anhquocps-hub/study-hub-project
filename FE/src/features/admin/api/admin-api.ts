// Gọi API F12 thật của BE (tag F12 trong specs/api/openapi.yaml).
import { request } from '../../../services/http-client';
import {
  adminCommunitySchema,
  adminCommunityPageSchema,
  adminPostPageSchema,
  adminPostSchema,
  adminReportPageSchema,
  adminReportSchema,
  adminStatsSchema,
  adminUserActivitySchema,
  ownerCandidatePageSchema,
  type AdminCommunity,
  type AdminCommunityPage,
  type AdminPost,
  type AdminPostPage,
  type AdminReport,
  type AdminReportPage,
  type AdminStats,
  type AdminUserActivity,
  type CommunityAction,
  type CommunityInput,
  type CommunityQuery,
  type ModerationAction,
  type OwnerCandidatePage,
  type PostQuery,
  type ReportQuery,
} from '../model/admin-schemas';

/** Dựng query string, bỏ giá trị rỗng / false. */
function qs(params: Record<string, string | boolean | undefined>): string {
  const search = new URLSearchParams({ limit: '20' });
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '' || value === false) continue;
    search.set(key, String(value));
  }
  return search.toString();
}

const post = (path: string, body?: object) => request(path, { method: 'POST', ...(body && { body: JSON.stringify(body) }) });

export async function getStats(signal?: AbortSignal): Promise<AdminStats> {
  return adminStatsSchema.parse(await request('/admin/stats', { signal }));
}

export async function listReports(query: ReportQuery, signal?: AbortSignal): Promise<AdminReportPage> {
  const params = qs({ status: query.status, targetType: query.targetType, cursor: query.cursor });
  return adminReportPageSchema.parse(await request(`/admin/reports?${params}`, { signal }));
}

export async function reviewReport(id: string): Promise<AdminReport> {
  return adminReportSchema.parse(await post(`/admin/reports/${encodeURIComponent(id)}/review`));
}

export async function resolveReport(id: string, action: ModerationAction, note: string): Promise<AdminReport> {
  return adminReportSchema.parse(await post(`/admin/reports/${encodeURIComponent(id)}/resolve`, { action, note }));
}

export async function rejectReport(id: string, note: string): Promise<AdminReport> {
  return adminReportSchema.parse(await post(`/admin/reports/${encodeURIComponent(id)}/reject`, { note }));
}

export async function listPosts(query: PostQuery, signal?: AbortSignal): Promise<AdminPostPage> {
  const params = qs({ q: query.q.trim(), type: query.type, status: query.status, reported: query.reported, cursor: query.cursor });
  return adminPostPageSchema.parse(await request(`/admin/posts?${params}`, { signal }));
}

export async function setPostRemoved(id: string, removed: boolean): Promise<AdminPost> {
  return adminPostSchema.parse(await post(`/admin/posts/${encodeURIComponent(id)}/${removed ? 'remove' : 'restore'}`));
}

export async function listCommunities(query: CommunityQuery, signal?: AbortSignal): Promise<AdminCommunityPage> {
  const params = qs({ q: query.q.trim(), type: query.type, status: query.status, cursor: query.cursor });
  return adminCommunityPageSchema.parse(await request(`/admin/communities?${params}`, { signal }));
}

export async function changeCommunityStatus(id: string, action: CommunityAction): Promise<AdminCommunity> {
  return adminCommunitySchema.parse(await post(`/admin/communities/${encodeURIComponent(id)}/${action}`));
}

/** Tạo bằng POST /communities của F03: admin tạo thì có hiệu lực ngay (BR-F03-06). */
export async function createCommunity(input: CommunityInput): Promise<void> {
  await post('/communities', {
    name: input.name,
    description: input.description,
    type: input.type,
    visibility: input.visibility,
    ...(input.universityId && { universityId: input.universityId }),
    ...(input.subjectCode.trim() && { subjectCode: input.subjectCode.trim() }),
  });
}

/** Sửa bằng PATCH /communities/:id của F03: chỉ tên, mô tả, phạm vi. */
export async function updateCommunity(id: string, input: Pick<CommunityInput, 'name' | 'description' | 'visibility'>): Promise<void> {
  await request(`/communities/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name: input.name, description: input.description, visibility: input.visibility }),
  });
}

export async function listOwnerCandidates(id: string, q: string, cursor?: string, signal?: AbortSignal): Promise<OwnerCandidatePage> {
  const params = qs({ status: 'ACTIVE', q: q.trim(), cursor });
  return ownerCandidatePageSchema.parse(await request(`/communities/${encodeURIComponent(id)}/members?${params}`, { signal }));
}

/** F15: đổi chủ hộ cộng đồng khi chủ bị khóa hoặc bỏ đi. BE ghi log. */
export async function transferOwnership(id: string, userId: string): Promise<void> {
  await post(`/communities/${encodeURIComponent(id)}/transfer-ownership`, { userId });
}

export async function getUserActivity(userId: string, signal?: AbortSignal): Promise<AdminUserActivity> {
  return adminUserActivitySchema.parse(await request(`/admin/users/${encodeURIComponent(userId)}/activity`, { signal }));
}
