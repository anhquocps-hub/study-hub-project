// Mock F08, cùng chữ ký với space-api.ts. Dữ liệu trong bộ nhớ, đủ để demo và test giao diện.
import { ApiError } from '../../../services/http-client';
import { mockDb } from '../../../test/mock-db';
import type { ChatRoom } from '../model/chat-schemas';
import {
  channelNameSchema,
  spaceNameSchema,
  type InviteCandidate,
  type InviteLink,
  type InviteLinkExpiry,
  type InviteLinkPreview,
  type InviteResult,
  type RoleChanges,
  type SpaceCard,
  type SpaceChannel,
  type SpaceInvite,
  type SpaceMember,
} from '../model/space-schemas';
import { addMockSpace, getMyRooms, getRoom } from './chat-api.mock';

const members = new Map<string, SpaceMember[]>();
const channels = new Map<string, SpaceChannel[]>();

function me() {
  const userId = mockDb.session.getUserId();
  if (!userId) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  return userId;
}

function membersOf(spaceId: string): SpaceMember[] {
  if (!members.has(spaceId)) {
    const userId = me();
    const joinedAt = new Date().toISOString();
    members.set(spaceId, [
      { id: userId, fullName: mockDb.getProfile(userId)?.fullName ?? 'Bạn', avatarUrl: null, role: 'OWNER', joinedAt },
      { id: 'u-tran-tuan', fullName: 'Trần Minh Tuấn', avatarUrl: null, role: 'MODERATOR', joinedAt },
      { id: 'u-mai', fullName: 'Nguyễn Thị Mai', avatarUrl: null, role: 'MEMBER', joinedAt },
    ]);
  }
  return members.get(spaceId)!;
}

function channelsOf(spaceId: string): SpaceChannel[] {
  if (!channels.has(spaceId)) channels.set(spaceId, [{ id: `${spaceId}-general`, name: 'general', position: 0, isDefault: true }]);
  return channels.get(spaceId)!;
}

export async function listMembers(spaceId: string): Promise<SpaceMember[]> {
  await mockDb.delay(150);
  return [...membersOf(spaceId)];
}

export async function changeRole(spaceId: string, userId: string, role: 'MODERATOR' | 'MEMBER'): Promise<void> {
  await mockDb.delay(150);
  members.set(spaceId, membersOf(spaceId).map((m) => (m.id === userId ? { ...m, role } : m)));
}

export async function kickMember(spaceId: string, userId: string): Promise<void> {
  await mockDb.delay(150);
  members.set(spaceId, membersOf(spaceId).filter((m) => m.id !== userId));
}

export const banMember = kickMember;

export async function transferOwnership(spaceId: string, userId: string): Promise<RoleChanges> {
  await mockDb.delay(150);
  const owner = membersOf(spaceId).find((m) => m.role === 'OWNER');
  if (owner?.id !== me()) throw new ApiError(403, 'Chỉ chủ nhóm được chuyển quyền chủ.');
  if (!membersOf(spaceId).some((m) => m.id === userId && m.role !== 'OWNER')) {
    throw new ApiError(400, 'Người này không phải thành viên của nhóm.', {}, { code: 'NOT_MEMBER' });
  }
  const changes: RoleChanges['members'] = [{ id: userId, role: 'OWNER' }, { id: owner.id, role: 'MODERATOR' }];
  members.set(spaceId, membersOf(spaceId).map((m) => ({ ...m, role: changes.find((c) => c.id === m.id)?.role ?? m.role })));
  return { members: changes };
}

export async function leaveSpace(spaceId: string): Promise<void> {
  await mockDb.delay(150);
  const userId = me();
  if (membersOf(spaceId).find((m) => m.id === userId)?.role === 'OWNER') {
    throw new ApiError(400, 'Chủ nhóm không thể rời nhóm. Bạn có thể chuyển quyền chủ hoặc đóng nhóm.');
  }
  members.set(spaceId, membersOf(spaceId).filter((m) => m.id !== userId));
}

export async function closeSpace(): Promise<void> {
  await mockDb.delay(150);
}

export async function listChannels(spaceId: string): Promise<SpaceChannel[]> {
  await mockDb.delay(150);
  return [...channelsOf(spaceId)];
}

function checkName(spaceId: string, raw: string, exceptId?: string) {
  const parsed = channelNameSchema.safeParse(raw);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message, { name: parsed.error.issues[0].message });
  if (channelsOf(spaceId).some((c) => c.name === parsed.data && c.id !== exceptId)) {
    throw new ApiError(409, 'Tên kênh đã tồn tại.', { name: 'Tên kênh đã tồn tại.' });
  }
  return parsed.data;
}

export async function createChannel(spaceId: string, name: string): Promise<SpaceChannel> {
  await mockDb.delay(150);
  const list = channelsOf(spaceId);
  const channel = { id: crypto.randomUUID(), name: checkName(spaceId, name), position: list.length, isDefault: false };
  channels.set(spaceId, [...list, channel]);
  return channel;
}

/** Mock dùng chung kho kênh theo id phòng nên cộng đồng gọi lại hàm của Space. */
export const createCommunityChannel = createChannel;

function spaceOfChannel(channelId: string) {
  for (const [spaceId, list] of channels) if (list.some((c) => c.id === channelId)) return spaceId;
  throw new ApiError(404, 'Không tìm thấy kênh.');
}

export async function renameChannel(channelId: string, name: string): Promise<SpaceChannel> {
  await mockDb.delay(150);
  const spaceId = spaceOfChannel(channelId);
  const clean = checkName(spaceId, name, channelId);
  const list = channelsOf(spaceId).map((c) => (c.id === channelId ? { ...c, name: clean } : c));
  channels.set(spaceId, list);
  return list.find((c) => c.id === channelId)!;
}

export async function deleteChannel(channelId: string): Promise<void> {
  await mockDb.delay(150);
  const spaceId = spaceOfChannel(channelId);
  if (channelsOf(spaceId).find((c) => c.id === channelId)?.isDefault) throw new ApiError(403, 'Không xóa được kênh mặc định.');
  channels.set(spaceId, channelsOf(spaceId).filter((c) => c.id !== channelId));
}

// ---- Tự tạo Space, trang /spaces, lời mời và link mời ----

const FRIENDS = [
  { id: 'u-le-nam', fullName: 'Lê Nam', avatarUrl: null, universityName: 'HCMUTE' },
  { id: 'u-tran-tuan', fullName: 'Trần Minh Tuấn', avatarUrl: null, universityName: 'HCMUTE' },
  { id: 'u-khoa', fullName: 'Lê Đăng Khoa', avatarUrl: null, universityName: 'UIT' },
];
const invited = new Map<string, Set<string>>();
const links = new Map<string, InviteLink[]>();
const myInvites: SpaceInvite[] = [
  {
    id: 'si-1',
    space: { id: 'nhom-ctdl', name: 'Nhóm ôn CTDL & GT', memberCount: 4 },
    inviter: FRIENDS[0],
    createdAt: new Date(Date.now() - 3_600_000).toISOString(),
  },
];

export async function createSpace(input: { name: string; description: string }): Promise<ChatRoom> {
  await mockDb.delay(150);
  const parsed = spaceNameSchema.safeParse(input.name);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0].message, { name: parsed.error.issues[0].message });
  const summary = { id: crypto.randomUUID(), kind: 'SPACE' as const, name: parsed.data, badge: { text: 'Nhóm', tone: 'accent' as const } };
  addMockSpace(summary);
  const room = await getRoom('SPACE', summary.id);
  return { ...room, description: input.description, viewerRole: 'OWNER' };
}

export async function listSpaceOverview(status: 'active' | 'closed'): Promise<SpaceCard[]> {
  await mockDb.delay(150);
  if (status === 'closed') return [];
  const rooms = (await getMyRooms()).filter((r) => r.kind === 'SPACE');
  return rooms.map((r) => {
    const i = r.id === 'expense-tracker' ? 0 : 1;
    return {
    id: r.id,
    name: r.name,
    description: i === 0 ? 'Ứng dụng quản lý chi tiêu cá nhân, đồ án môn Lập trình Web.' : '',
    status: 'ACTIVE',
    origin: i === 0 ? 'RECRUITMENT' : 'STANDALONE',
    viewerRole: i === 0 ? 'OWNER' : 'MEMBER',
    memberCount: 3 + i,
    onlineCount: 1,
    lastMessage: i === 0 ? { authorName: 'Lê Nam', excerpt: 'Tối nay họp chốt ERD nha', createdAt: new Date().toISOString() } : null,
    createdAt: new Date(Date.now() - i * 86_400_000).toISOString(),
    closedAt: null,
  } satisfies SpaceCard;
  });
}

export async function listInviteCandidates(spaceId: string): Promise<InviteCandidate[]> {
  await mockDb.delay(150);
  const memberIds = new Set(membersOf(spaceId).map((m) => m.id));
  const pending = invited.get(spaceId) ?? new Set();
  return FRIENDS.map((user) => ({
    user,
    state: memberIds.has(user.id) ? 'MEMBER' : pending.has(user.id) ? 'INVITED' : 'AVAILABLE',
  }));
}

export async function inviteToSpace(spaceId: string, userIds: string[]): Promise<InviteResult> {
  await mockDb.delay(150);
  const pending = invited.get(spaceId) ?? new Set<string>();
  invited.set(spaceId, pending);
  const memberIds = new Set(membersOf(spaceId).map((m) => m.id));
  const result: InviteResult = { invited: [], skipped: [] };
  for (const userId of userIds) {
    if (memberIds.has(userId)) result.skipped.push({ userId, reason: 'ALREADY_MEMBER' });
    else if (pending.has(userId)) result.skipped.push({ userId, reason: 'ALREADY_INVITED' });
    else {
      pending.add(userId);
      result.invited.push(userId);
    }
  }
  return result;
}

export async function listMySpaceInvites(): Promise<SpaceInvite[]> {
  await mockDb.delay(150);
  me();
  return [...myInvites];
}

export async function acceptSpaceInvite(inviteId: string): Promise<{ spaceId: string }> {
  await mockDb.delay(150);
  const index = myInvites.findIndex((i) => i.id === inviteId);
  if (index < 0) throw new ApiError(404, 'Không tìm thấy lời mời.');
  const [invite] = myInvites.splice(index, 1);
  addMockSpace({ id: invite.space.id, kind: 'SPACE', name: invite.space.name, badge: { text: 'Nhóm', tone: 'accent' } });
  return { spaceId: invite.space.id };
}

export async function declineSpaceInvite(inviteId: string): Promise<void> {
  await mockDb.delay(150);
  const index = myInvites.findIndex((i) => i.id === inviteId);
  if (index >= 0) myInvites.splice(index, 1);
}

export async function listInviteLinks(spaceId: string): Promise<InviteLink[]> {
  await mockDb.delay(150);
  return [...(links.get(spaceId) ?? [])];
}

export async function createInviteLink(spaceId: string, input: { expiresIn: InviteLinkExpiry; maxUses: number | null }): Promise<InviteLink> {
  await mockDb.delay(150);
  const userId = me();
  const days = input.expiresIn === '1d' ? 1 : input.expiresIn === '7d' ? 7 : null;
  const link: InviteLink = {
    id: crypto.randomUUID(),
    code: Math.random().toString(36).slice(2, 10),
    expiresAt: days === null ? null : new Date(Date.now() + days * 86_400_000).toISOString(),
    maxUses: input.maxUses,
    uses: 0,
    createdBy: { id: userId, fullName: mockDb.getProfile(userId)?.fullName ?? 'Bạn' },
    createdAt: new Date().toISOString(),
  };
  links.set(spaceId, [link, ...(links.get(spaceId) ?? [])]);
  return link;
}

export async function revokeInviteLink(linkId: string): Promise<void> {
  await mockDb.delay(150);
  for (const [spaceId, list] of links) links.set(spaceId, list.filter((l) => l.id !== linkId));
}

function findLink(code: string) {
  for (const [spaceId, list] of links) {
    const link = list.find((l) => l.code === code);
    if (link) return { spaceId, link };
  }
  throw new ApiError(404, 'Link mời không tồn tại.');
}

export async function previewInviteLink(code: string): Promise<InviteLinkPreview> {
  await mockDb.delay(150);
  const { spaceId } = findLink(code);
  const room = (await getMyRooms()).find((r) => r.id === spaceId);
  return {
    code,
    status: 'VALID',
    space: { id: spaceId, name: room?.name ?? 'Nhóm', description: '', memberCount: membersOf(spaceId).length },
    membership: membersOf(spaceId).some((m) => m.id === me()) ? 'MEMBER' : 'NONE',
  };
}

export async function joinByInviteLink(code: string): Promise<{ spaceId: string }> {
  await mockDb.delay(150);
  const { spaceId, link } = findLink(code);
  link.uses += 1;
  return { spaceId };
}
