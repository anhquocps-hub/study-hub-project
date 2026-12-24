import type { GroupRole } from '@prisma/client';
import { prisma } from '../db/client.js';
import type { TokenPayload } from '../types/auth.types.js';
import { NotFoundError } from '../utils/errors.js';
import { channelAccess } from './message.service.js';
import { emitToChannels, isOnline, setPresenceListener } from './realtime.js';

type Actor = Pick<TokenPayload, 'userId' | 'role'>;

/** Cộng đồng đông người: chỉ trả tối đa ngần này người mỗi nhóm (đếm thì vẫn đủ). */
export const MAX_ONLINE_LISTED = 100;
export const MAX_OFFLINE_LISTED = 50;

const ROLE_ORDER: Record<GroupRole, number> = { OWNER: 0, MODERATOR: 1, MEMBER: 2 };

/** Kênh của mọi nhóm / cuộc trò chuyện riêng người này đang ở: nơi cần báo người này online / offline. */
async function channelIdsOf(userId: string) {
  const channels = await prisma.channel.findMany({
    where: {
      OR: [
        { space: { status: 'ACTIVE', members: { some: { userId, status: 'ACTIVE' } } } },
        { community: { members: { some: { userId, status: 'ACTIVE' } } } },
        { direct: { OR: [{ userAId: userId }, { userBId: userId }] } },
      ],
    },
    select: { id: true },
  });
  return channels.map((c) => c.id);
}

setPresenceListener((userId, online) => {
  channelIdsOf(userId)
    .then((ids) => emitToChannels(ids, 'PRESENCE_CHANGED', { userId, online }))
    .catch((error: unknown) => console.error('[presence] không phát được trạng thái', error));
});

interface MemberRow {
  userId: string;
  role: GroupRole | null;
}

const userSelect = { id: true, fullName: true, profile: { select: { avatarUrl: true } } } as const;

/**
 * Thành viên của nhóm chứa kênh (Space, cộng đồng, hoặc hai người của tin nhắn riêng), chia trực tuyến /
 * ngoại tuyến. Mỗi nhóm xếp theo vai trò (trưởng nhóm, điều hành viên, thành viên) rồi theo tên.
 */
export async function listChannelMembers(channelId: string, actor: Actor) {
  const access = await channelAccess(channelId, actor);
  if (!access.canRead) throw new NotFoundError('Không tìm thấy kênh.');
  const channel = await prisma.channel.findUniqueOrThrow({
    where: { id: channelId },
    select: { spaceId: true, communityId: true, direct: { select: { userAId: true, userBId: true } } },
  });

  let rows: MemberRow[];
  if (channel.spaceId) {
    rows = await prisma.spaceMember.findMany({ where: { spaceId: channel.spaceId, status: 'ACTIVE' }, select: { userId: true, role: true } });
  } else if (channel.communityId) {
    rows = await prisma.communityMember.findMany({
      where: { communityId: channel.communityId, status: 'ACTIVE' },
      select: { userId: true, role: true },
    });
  } else {
    rows = channel.direct ? [channel.direct.userAId, channel.direct.userBId].map((userId) => ({ userId, role: null })) : [];
  }

  const online = rows.filter((r) => isOnline(r.userId));
  const offline = rows.filter((r) => !isOnline(r.userId));
  // Tên cần cho thứ tự nên lấy cả người của hai nhóm, rồi mới cắt bớt.
  const users = new Map(
    (await prisma.user.findMany({ where: { id: { in: rows.map((r) => r.userId) } }, select: userSelect })).map((u) => [u.id, u]),
  );
  const view = (list: MemberRow[], max: number) =>
    list
      .filter((r) => users.has(r.userId))
      .map((r) => {
        const user = users.get(r.userId)!;
        return { id: user.id, fullName: user.fullName, avatarUrl: user.profile?.avatarUrl ?? null, role: r.role };
      })
      .sort(
        (a, b) =>
          (a.role ? ROLE_ORDER[a.role] : 3) - (b.role ? ROLE_ORDER[b.role] : 3) || a.fullName.localeCompare(b.fullName, 'vi'),
      )
      .slice(0, max);

  return {
    onlineCount: online.length,
    offlineCount: offline.length,
    online: view(online, MAX_ONLINE_LISTED),
    offline: view(offline, MAX_OFFLINE_LISTED),
  };
}
