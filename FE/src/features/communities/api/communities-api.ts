// Gọi Community API thật của BE.
import { request } from '../../../services/http-client';
import { z } from 'zod';
import {
  communityListSchema,
  communityMemberSchema,
  type CommunityMember,
  communitySchema,
  type Community,
  type CommunityType,
  type CreateCommunityInput,
  type CommunityRole,
  type CommunitySettingsInput,
  memberPageSchema,
  type MemberPage,
  roleChangesSchema,
  type RoleChanges,
} from '../model/community-schemas';

export interface CommunityQuery {
  /** joined = đã tham gia; discover = chưa tham gia. */
  scope: 'joined' | 'discover';
  type?: CommunityType;
  /** Tìm theo tên, mã môn, tên trường. */
  q?: string;
}

export async function listCommunities(query: CommunityQuery, signal?: AbortSignal): Promise<Community[]> {
  const params = new URLSearchParams({ scope: query.scope });
  if (query.type) params.set('type', query.type);
  if (query.q) params.set('q', query.q);
  return communityListSchema.parse(await request(`/communities?${params}`, { signal }));
}

export async function getCommunity(communityId: string, signal?: AbortSignal): Promise<Community> {
  return communitySchema.parse(await request(`/communities/${encodeURIComponent(communityId)}`, { signal }));
}

/** Người tạo thành chủ cộng đồng. Cộng đồng trường (UNIVERSITY) cần Admin duyệt: status PENDING_APPROVAL. */
export async function createCommunity(input: CreateCommunityInput): Promise<Community> {
  const data = await request('/communities', {
    method: 'POST',
    body: JSON.stringify({
      name: input.name.trim(),
      description: input.description.trim(),
      type: input.type,
      visibility: input.visibility,
      ...(input.universityId && { universityId: input.universityId }),
      ...(input.type === 'SUBJECT' && input.subjectCode.trim() && { subjectCode: input.subjectCode.trim().toUpperCase() }),
    }),
  });
  return communitySchema.parse(data);
}

/** Public / School-only: vào ngay (MEMBER). Private: tạo yêu cầu (PENDING). BE trả cộng đồng sau khi cập nhật. */
export async function joinCommunity(communityId: string): Promise<Community> {
  const data = await request(`/communities/${encodeURIComponent(communityId)}/join`, { method: 'POST' });
  return communitySchema.parse(data);
}

/** Hủy yêu cầu tham gia đang chờ duyệt. */
export async function cancelJoinRequest(communityId: string): Promise<Community> {
  const data = await request(`/communities/${encodeURIComponent(communityId)}/join-request`, { method: 'DELETE' });
  return communitySchema.parse(data);
}

export async function leaveCommunity(communityId: string): Promise<Community> {
  const data = await request(`/communities/${encodeURIComponent(communityId)}/membership`, { method: 'DELETE' });
  return communitySchema.parse(data);
}

/** Tìm thành viên đang hoạt động theo tên (BE: chỉ thành viên mới gọi được). */
export async function searchMembers(communityId: string, q: string, signal?: AbortSignal): Promise<CommunityMember[]> {
  const params = new URLSearchParams({ status: 'ACTIVE', limit: '8' });
  if (q.trim()) params.set('q', q.trim());
  const data = await request(`/communities/${encodeURIComponent(communityId)}/members?${params}`, { signal });
  return z.object({ items: z.array(communityMemberSchema) }).parse(data).items;
}

const base = (communityId: string) => `/communities/${encodeURIComponent(communityId)}`;

export interface MemberQuery {
  status: 'ACTIVE' | 'PENDING' | 'BANNED';
  q?: string;
  cursor?: string | null;
}

/** Danh sách thành viên, yêu cầu đang chờ (chủ / điều hành viên) hoặc người bị chặn (chỉ chủ). */
export async function listMembers(communityId: string, query: MemberQuery, signal?: AbortSignal): Promise<MemberPage> {
  const params = new URLSearchParams({ status: query.status, limit: '20' });
  if (query.q?.trim()) params.set('q', query.q.trim());
  if (query.cursor) params.set('cursor', query.cursor);
  return memberPageSchema.parse(await request(`${base(communityId)}/members?${params}`, { signal }));
}

export async function approveMember(communityId: string, userId: string): Promise<void> {
  await request(`${base(communityId)}/members/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'ACTIVE' }),
  });
}

/** Mời ra khỏi cộng đồng, hoặc từ chối người đang chờ duyệt (cùng một API). */
export async function removeMember(communityId: string, userId: string): Promise<void> {
  await request(`${base(communityId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

/** Chặn thành viên hoặc người đang chờ (chỉ chủ): mất quyền xem, không xin vào lại được. */
export async function banMember(communityId: string, userId: string): Promise<void> {
  await request(`${base(communityId)}/members/${encodeURIComponent(userId)}/ban`, { method: 'POST' });
}

/** Bỏ chặn: người đó xin vào lại như người mới. */
export async function unbanMember(communityId: string, userId: string): Promise<void> {
  await request(`${base(communityId)}/members/${encodeURIComponent(userId)}/ban`, { method: 'DELETE' });
}

export async function changeMemberRole(communityId: string, userId: string, role: Exclude<CommunityRole, 'OWNER'>): Promise<void> {
  await request(`${base(communityId)}/members/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

/** F15: chủ trao quyền cho một thành viên, mình thành điều hành viên. */
export async function transferOwnership(communityId: string, userId: string): Promise<RoleChanges> {
  const data = await request(`${base(communityId)}/transfer-ownership`, { method: 'POST', body: JSON.stringify({ userId }) });
  return roleChangesSchema.parse(data);
}

export async function updateCommunity(communityId: string, input: CommunitySettingsInput): Promise<Community> {
  const data = await request(base(communityId), {
    method: 'PATCH',
    body: JSON.stringify({ name: input.name.trim(), description: input.description.trim(), visibility: input.visibility }),
  });
  return communitySchema.parse(data);
}

/** Lưu trữ: cộng đồng ẩn khỏi mọi danh sách, không xóa dữ liệu. */
export async function archiveCommunity(communityId: string): Promise<void> {
  await request(base(communityId), { method: 'DELETE' });
}
