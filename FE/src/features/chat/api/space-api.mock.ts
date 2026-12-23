// Mock F08, cùng chữ ký với space-api.ts. Dữ liệu trong bộ nhớ, đủ để demo và test giao diện.
import { ApiError } from '../../../services/http-client';
import { mockDb } from '../../../test/mock-db';
import { channelNameSchema, type SpaceChannel, type SpaceMember } from '../model/space-schemas';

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

export async function leaveSpace(spaceId: string): Promise<void> {
  await mockDb.delay(150);
  const userId = me();
  if (membersOf(spaceId).find((m) => m.id === userId)?.role === 'OWNER') {
    throw new ApiError(400, 'Chủ nhóm không thể rời nhóm. Bạn có thể đóng nhóm.');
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
