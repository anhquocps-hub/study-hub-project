// Mock Community API, dùng khi VITE_USE_MOCK_API=true. Cùng chữ ký hàm với communities-api.ts.
import { ApiError } from '../../../services/http-client';
import { MOCK_COMMUNITIES, mockBans, mockMemberships, mockRoles, type CommunitySeed } from '../../../test/mock-communities';
import { mockDb } from '../../../test/mock-db';
import { mockSchool } from '../../../test/mock-school';
import { mockStore as mockPosts } from '../../posts/api/posts-mock-store';
import {
  communityPermissions as perms,
  normalizeSearch,
  type Community,
  type CommunityMember,
  type CommunityRole,
  type CommunitySettingsInput,
  type CreateCommunityInput,
  type MemberPage,
  type RoleChanges,
} from '../model/community-schemas';
import type { CommunityQuery, MemberQuery } from './communities-api';

function requireSession() {
  const userId = mockDb.session.getUserId();
  if (!userId) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  return userId;
}

/** Ghép dữ liệu gốc với trạng thái của người đang xem, giống BE. */
function view(seed: CommunitySeed, userId: string): Community {
  const membership = mockMemberships.of(userId)[seed.id] ?? 'NONE';
  const myUniversityId = mockDb.getProfile(userId)?.university?.id ?? null;
  // Giống BE (BR-F14-05): cộng đồng nội bộ trường cần cùng trường và đã xác minh trường đó.
  const joinBlocker = mockBans.has(seed.id, userId)
    ? ('BANNED' as const)
    : seed.visibility !== 'SCHOOL_ONLY'
      ? null
      : seed.university?.id !== myUniversityId
        ? ('OTHER_SCHOOL' as const)
        : mockSchool.isVerified(userId, myUniversityId)
          ? null
          : ('NOT_VERIFIED' as const);
  const canJoin = joinBlocker === null;
  const postCount = mockPosts.load().posts.filter((p) => p.communityId === seed.id).length;
  const myRole = membership === 'MEMBER' ? mockRoles.of(seed.id, userId) : null;
  const pendingCount = perms.canApprove(myRole) ? peopleWith(seed.id, 'PENDING').length : 0;
  return {
    ...seed,
    membership,
    canJoin,
    joinBlocker,
    postCount,
    myRole,
    pendingCount,
    memberCount: seed.memberCount + (membership === 'MEMBER' ? 1 : 0),
  };
}

/** Người có trạng thái này trong cộng đồng (tài khoản mock). */
function peopleWith(communityId: string, status: 'MEMBER' | 'PENDING') {
  return mockDb.listAccounts().filter((a) => mockMemberships.of(a.profile.userId)[communityId] === status);
}

function find(communityId: string, userId: string) {
  const seed = MOCK_COMMUNITIES.find((item) => item.id === communityId);
  if (!seed) throw new ApiError(404, 'Không tìm thấy cộng đồng.');
  return view(seed, userId);
}

export async function listCommunities(query: CommunityQuery, signal?: AbortSignal): Promise<Community[]> {
  await mockDb.delay(350);
  signal?.throwIfAborted();
  const userId = requireSession();
  const keyword = normalizeSearch(query.q?.trim() ?? '');
  return MOCK_COMMUNITIES.map((seed) => view(seed, userId)).filter((item) => {
    const joined = item.membership === 'MEMBER';
    if (query.scope === 'joined' ? !joined : joined) return false;
    if (query.type && item.type !== query.type) return false;
    if (!keyword) return true;
    return normalizeSearch(`${item.name} ${item.subjectCode ?? ''} ${item.university?.shortName ?? ''}`).includes(keyword);
  });
}

export async function getCommunity(communityId: string, signal?: AbortSignal): Promise<Community> {
  await mockDb.delay(300);
  signal?.throwIfAborted();
  return find(communityId, requireSession());
}

export async function createCommunity(input: CreateCommunityInput): Promise<Community> {
  await mockDb.delay(300);
  const userId = requireSession();
  if (input.name.trim().length < 3) throw new ApiError(400, 'Dữ liệu không hợp lệ.', { name: 'Tên cộng đồng cần ít nhất 3 ký tự.' });
  // Giống BE (BR-F14-06)
  if (input.type === 'UNIVERSITY') {
    throw new ApiError(403, 'Cộng đồng chung của trường do quản trị viên tạo.', {}, { code: 'UNIVERSITY_ADMIN_ONLY' });
  }
  const myUniversityId = mockDb.getProfile(userId)?.university?.id ?? null;
  if (input.universityId && (input.universityId !== myUniversityId || !mockSchool.isVerified(userId, myUniversityId))) {
    throw new ApiError(
      403,
      'Bạn cần xác minh là sinh viên của trường này để tạo cộng đồng gắn với trường.',
      {},
      { code: 'SCHOOL_NOT_VERIFIED' },
    );
  }
  const seed: CommunitySeed = {
    id: crypto.randomUUID(),
    name: input.name.trim(),
    type: input.type,
    visibility: input.visibility,
    university: input.universityId ? { id: input.universityId, shortName: input.universityId.toUpperCase() } : null,
    subjectCode: input.type === 'SUBJECT' ? input.subjectCode.trim().toUpperCase() || null : null,
    description: input.description.trim(),
    memberCount: 0,
  };
  MOCK_COMMUNITIES.push(seed);
  mockMemberships.set(userId, seed.id, 'MEMBER');
  mockRoles.set(seed.id, userId, 'OWNER');
  return { ...view(seed, userId), status: input.universityId ? 'PENDING_APPROVAL' : 'ACTIVE' };
}

export async function joinCommunity(communityId: string): Promise<Community> {
  await mockDb.delay(500);
  const userId = requireSession();
  const community = find(communityId, userId);
  if (community.membership !== 'NONE') return community; // bấm 2 lần: không tạo thêm yêu cầu
  if (community.joinBlocker === 'BANNED') throw new ApiError(403, 'Bạn đã bị chặn khỏi cộng đồng này.');
  if (community.joinBlocker === 'NOT_VERIFIED') {
    throw new ApiError(403, 'Hãy xác minh bạn là sinh viên của trường để tham gia cộng đồng này.', {}, { code: 'SCHOOL_NOT_VERIFIED' });
  }
  if (!community.canJoin)
    throw new ApiError(403, `Chỉ sinh viên ${community.university?.shortName ?? 'cùng trường'} được tham gia cộng đồng này.`);
  mockMemberships.set(userId, communityId, community.visibility === 'PRIVATE' ? 'PENDING' : 'MEMBER');
  return find(communityId, userId);
}

export async function cancelJoinRequest(communityId: string): Promise<Community> {
  await mockDb.delay(400);
  const userId = requireSession();
  if (find(communityId, userId).membership === 'PENDING') mockMemberships.set(userId, communityId, 'NONE');
  return find(communityId, userId);
}

export async function leaveCommunity(communityId: string): Promise<Community> {
  await mockDb.delay(400);
  const userId = requireSession();
  if (find(communityId, userId).membership === 'MEMBER') mockMemberships.set(userId, communityId, 'NONE');
  return find(communityId, userId);
}

export async function searchMembers(communityId: string, q: string): Promise<CommunityMember[]> {
  await mockDb.delay(150);
  requireSession();
  const needle = normalizeSearch(q);
  return mockDb
    .listAccounts()
    .filter((a) => mockMemberships.of(a.profile.userId)[communityId] === 'MEMBER')
    .filter((a) => !needle || normalizeSearch(a.profile.fullName).includes(needle))
    .slice(0, 8)
    .map((a) => ({ id: a.profile.userId, fullName: a.profile.fullName, avatarUrl: a.profile.avatarUrl }));
}

const MOCK_JOINED_AT = '2026-12-01T08:00:00.000Z';

export async function listMembers(communityId: string, query: MemberQuery, signal?: AbortSignal): Promise<MemberPage> {
  await mockDb.delay(250);
  signal?.throwIfAborted();
  const userId = requireSession();
  const me = find(communityId, userId);
  const allowed =
    query.status === 'PENDING' ? perms.canApprove(me.myRole) : query.status === 'BANNED' ? perms.canBan(me.myRole) : me.membership === 'MEMBER';
  if (!allowed) throw new ApiError(403, 'Bạn không có quyền xem danh sách này.');
  const needle = normalizeSearch(query.q?.trim() ?? '');
  const people =
    query.status === 'BANNED'
      ? mockDb.listAccounts().filter((a) => mockBans.has(communityId, a.profile.userId))
      : peopleWith(communityId, query.status === 'PENDING' ? 'PENDING' : 'MEMBER');
  const items = people
    .filter((a) => !needle || normalizeSearch(a.profile.fullName).includes(needle))
    .map((a) => ({
      id: a.profile.userId,
      fullName: a.profile.fullName,
      avatarUrl: a.profile.avatarUrl,
      role: mockRoles.of(communityId, a.profile.userId),
      schoolVerified: mockSchool.isVerified(a.profile.userId, a.profile.university?.id),
      status: query.status,
      joinedAt: MOCK_JOINED_AT,
    }));
  return { items, nextCursor: null };
}

/** Kiểm quyền giống BE: người thực hiện phải có quyền và cấp cao hơn người bị tác động. */
function guard(communityId: string, targetId: string, allowed: (role: CommunityRole | null) => boolean, expected: 'MEMBER' | 'PENDING') {
  const me = find(communityId, requireSession());
  if (!allowed(me.myRole)) throw new ApiError(403, 'Bạn không có quyền làm việc này.');
  if (mockMemberships.of(targetId)[communityId] !== expected) throw new ApiError(404, 'Không tìm thấy thành viên phù hợp.');
  if (!perms.canManage(me.myRole, mockRoles.of(communityId, targetId))) throw new ApiError(403, 'Bạn không có quyền làm việc này.');
}

export async function approveMember(communityId: string, userId: string): Promise<void> {
  await mockDb.delay(300);
  guard(communityId, userId, perms.canApprove, 'PENDING');
  mockMemberships.set(userId, communityId, 'MEMBER');
}

export async function removeMember(communityId: string, userId: string): Promise<void> {
  await mockDb.delay(300);
  const status = mockMemberships.of(userId)[communityId] === 'PENDING' ? 'PENDING' : 'MEMBER';
  guard(communityId, userId, perms.canApprove, status);
  mockMemberships.set(userId, communityId, 'NONE');
  mockRoles.set(communityId, userId, 'MEMBER');
}

export async function banMember(communityId: string, userId: string): Promise<void> {
  await mockDb.delay(300);
  const me = find(communityId, requireSession());
  if (!perms.canBan(me.myRole)) throw new ApiError(403, 'Chỉ chủ cộng đồng được chặn thành viên.');
  if (mockBans.has(communityId, userId)) throw new ApiError(409, 'Người này đã bị chặn.');
  const status = mockMemberships.of(userId)[communityId];
  if (!status) throw new ApiError(404, 'Không tìm thấy thành viên phù hợp.');
  if (status === 'MEMBER' && !perms.canManage(me.myRole, mockRoles.of(communityId, userId))) throw new ApiError(403, 'Bạn không có quyền làm việc này.');
  mockMemberships.set(userId, communityId, 'NONE');
  mockRoles.set(communityId, userId, 'MEMBER');
  mockBans.set(communityId, userId, true);
}

export async function unbanMember(communityId: string, userId: string): Promise<void> {
  await mockDb.delay(300);
  if (!perms.canBan(find(communityId, requireSession()).myRole)) throw new ApiError(403, 'Chỉ chủ cộng đồng được bỏ chặn.');
  if (!mockBans.has(communityId, userId)) throw new ApiError(404, 'Người này không bị chặn.');
  mockBans.set(communityId, userId, false);
}

export async function changeMemberRole(communityId: string, userId: string, role: Exclude<CommunityRole, 'OWNER'>): Promise<void> {
  await mockDb.delay(300);
  guard(communityId, userId, perms.canChangeRole, 'MEMBER');
  mockRoles.set(communityId, userId, role);
}

export async function transferOwnership(communityId: string, userId: string): Promise<RoleChanges> {
  await mockDb.delay(300);
  const myId = requireSession();
  if (!perms.canTransfer(find(communityId, myId).myRole)) throw new ApiError(403, 'Chỉ chủ cộng đồng được chuyển quyền chủ.');
  if (userId === myId) throw new ApiError(400, 'Người này đang là chủ nhóm.', {}, { code: 'ALREADY_OWNER' });
  if (mockMemberships.of(userId)[communityId] !== 'MEMBER') {
    throw new ApiError(400, 'Người này không phải thành viên của nhóm.', {}, { code: 'NOT_MEMBER' });
  }
  mockRoles.set(communityId, userId, 'OWNER');
  mockRoles.set(communityId, myId, 'MODERATOR');
  return { members: [{ id: userId, role: 'OWNER' }, { id: myId, role: 'MODERATOR' }] };
}

export async function updateCommunity(communityId: string, input: CommunitySettingsInput): Promise<Community> {
  await mockDb.delay(300);
  const userId = requireSession();
  if (!perms.canEditSettings(find(communityId, userId).myRole)) throw new ApiError(403, 'Chỉ chủ cộng đồng được sửa cài đặt.');
  if (input.name.trim().length < 3) throw new ApiError(400, 'Dữ liệu không hợp lệ.', { name: 'Tên cộng đồng cần ít nhất 3 ký tự.' });
  const seed = MOCK_COMMUNITIES.find((item) => item.id === communityId)!;
  Object.assign(seed, { name: input.name.trim(), description: input.description.trim(), visibility: input.visibility });
  return find(communityId, userId);
}

export async function archiveCommunity(communityId: string): Promise<void> {
  await mockDb.delay(300);
  const userId = requireSession();
  if (!perms.canEditSettings(find(communityId, userId).myRole)) throw new ApiError(403, 'Chỉ chủ cộng đồng được lưu trữ.');
  MOCK_COMMUNITIES.splice(MOCK_COMMUNITIES.findIndex((item) => item.id === communityId), 1);
}
