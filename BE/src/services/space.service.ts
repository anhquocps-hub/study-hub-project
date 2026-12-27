import type { GroupRole } from '@prisma/client';
import { prisma } from '../db/client.js';
import { can, canManageMember, type GroupAction } from '../policies/group.policy.js';
import { ROOM_INCLUDE, toChatRoom } from '../utils/chat-room.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { ChangeRoleDto, CreateChannelDto, CreateSpaceDto, UpdateSpaceDto } from '../validations/space.validation.js';
import { CHANNEL_FIELDS } from './channel.service.js';
import { syncSeatsOfSpace } from './membership.service.js';
import { isOnline, revokeChannels, type RevokeReason } from './realtime.js';

/** Mỗi người tối đa bấy nhiêu Space tự tạo còn mở (không tính Space sinh từ bài tuyển). */
export const OWNED_STANDALONE_LIMIT = 10;
const LAST_MESSAGE_EXCERPT = 120;

/** BR-F09-05: người vừa mất tư cách thành viên không nhận thêm sự kiện của các kênh trong Space. */
async function revokeSpaceChannels(spaceId: string, userId: string, reason: RevokeReason) {
  const channels = await prisma.channel.findMany({ where: { spaceId }, select: { id: true } });
  revokeChannels(userId, channels.map((c) => c.id), reason);
}

const originOf = (space: { recruitmentId: string | null }) =>
  space.recruitmentId ? ('RECRUITMENT' as const) : ('STANDALONE' as const);

const BADGE = { text: 'Nhóm', tone: 'accent' as const };

/**
 * Câu hỏi đầu tiên của mọi thao tác. Có Space không (404)? Là thành viên không (403)?
 * Có action thì hỏi thêm: đủ quyền không (403)? Space còn mở không (400)?
 */
export async function requireRole(spaceId: string, userId: string, action?: GroupAction): Promise<GroupRole> {
  const space = await prisma.space.findUnique({
    where: { id: spaceId },
    select: { status: true, members: { where: { userId, status: 'ACTIVE' }, select: { role: true } } },
  });
  if (!space) throw new NotFoundError('Không tìm thấy Space.');
  const role = space.members[0]?.role;
  if (!role) throw new ForbiddenError('Bạn không phải thành viên của Space này.');
  if (action && !can(role, action)) throw new ForbiddenError();
  if (action && space.status === 'CLOSED') throw new BadRequestError('Space này đã đóng.');
  return role;
}

/**
 * Người sắp bị kick, cấm hoặc đổi vai trò: phải đang là thành viên và có cấp thấp hơn người thực hiện.
 * Khóa trả về loại trừ OWNER: người này có thể vừa được trao quyền chủ (F15) sau bước kiểm tra.
 */
async function requireTarget(spaceId: string, targetId: string, actorRole: GroupRole) {
  const key = { spaceId_userId: { spaceId, userId: targetId }, role: { not: 'OWNER' as const } };
  const target = await prisma.spaceMember.findUnique({ where: { spaceId_userId: key.spaceId_userId } });
  if (target?.status !== 'ACTIVE') throw new NotFoundError('Không tìm thấy thành viên phù hợp.');
  if (!canManageMember(actorRole, target.role)) throw new ForbiddenError();
  return key;
}

export class SpaceService {
  /** Tự tạo Space không cần bài tuyển: người tạo là Owner, có sẵn kênh #general. */
  static async create(userId: string, dto: CreateSpaceDto) {
    const owned = await prisma.space.count({ where: { ownerId: userId, recruitmentId: null, status: 'ACTIVE' } });
    if (owned >= OWNED_STANDALONE_LIMIT) {
      throw new ConflictError(
        `Bạn đã có ${OWNED_STANDALONE_LIMIT} nhóm tự tạo đang hoạt động. Đóng bớt một nhóm để tạo nhóm mới.`,
      ).withCode('SPACE_LIMIT');
    }
    const space = await prisma.space.create({
      data: {
        name: dto.name,
        description: dto.description,
        ownerId: userId,
        members: { create: { userId, role: 'OWNER', joinedVia: 'OWNER' } },
        channels: { create: { name: 'general', isDefault: true, createdById: userId } },
      },
      select: { id: true },
    });
    return SpaceService.getRoom(space.id, userId);
  }

  /** Thẻ nhóm cho trang /spaces: số người, ai đang online, tin gần nhất. Hoạt động gần nhất đứng trước. */
  static async listOverview(userId: string, status: 'active' | 'closed') {
    const rows = await prisma.spaceMember.findMany({
      where: { userId, status: 'ACTIVE', space: { status: status === 'active' ? 'ACTIVE' : 'CLOSED' } },
      select: {
        role: true,
        space: {
          select: {
            id: true,
            name: true,
            description: true,
            status: true,
            recruitmentId: true,
            createdAt: true,
            closedAt: true,
            members: { where: { status: 'ACTIVE' }, select: { userId: true } },
          },
        },
      },
    });
    const cards = await Promise.all(
      rows.map(async ({ role, space }) => {
        const last = await prisma.message.findFirst({
          where: { channel: { spaceId: space.id }, deletedAt: null },
          orderBy: { createdAt: 'desc' },
          select: { content: true, createdAt: true, sharedPostId: true, author: { select: { fullName: true } }, _count: { select: { attachments: true } } },
        });
        const excerpt = last
          ? last.content.trim() || (last.sharedPostId ? 'Đã chia sẻ một bài viết' : last._count.attachments ? 'Đã gửi tệp đính kèm' : '')
          : '';
        return {
          id: space.id,
          name: space.name,
          description: space.description,
          status: space.status,
          origin: originOf(space),
          viewerRole: role,
          memberCount: space.members.length,
          onlineCount: space.members.filter((m) => isOnline(m.userId)).length,
          lastMessage: last && {
            authorName: last.author.fullName,
            excerpt: excerpt.slice(0, LAST_MESSAGE_EXCERPT),
            createdAt: last.createdAt.toISOString(),
          },
          createdAt: space.createdAt.toISOString(),
          closedAt: space.closedAt?.toISOString() ?? null,
        };
      }),
    );
    const activity = (c: (typeof cards)[number]) => c.lastMessage?.createdAt ?? c.createdAt;
    return cards.sort((a, b) => activity(b).localeCompare(activity(a)));
  }

  static async listMine(userId: string) {
    const rows = await prisma.spaceMember.findMany({
      where: { userId, status: 'ACTIVE', space: { status: 'ACTIVE' } },
      select: { space: { select: { id: true, name: true } } },
      orderBy: { joinedAt: 'desc' },
    });
    return rows.map(({ space }) => ({ ...space, kind: 'SPACE' as const, badge: BADGE }));
  }

  /** Space đã đóng vẫn xem lại được. */
  static async getRoom(id: string, userId: string) {
    const viewerRole = await requireRole(id, userId);
    const space = await prisma.space.findUniqueOrThrow({ where: { id }, include: ROOM_INCLUDE });
    const room = toChatRoom({
      id,
      kind: 'SPACE',
      name: space.name,
      badge: BADGE,
      subtitle: space.status === 'CLOSED' ? 'Nhóm đã đóng' : '',
      description: space.description,
      channels: space.channels,
      memberCount: space._count.members,
      members: space.members,
      viewerRole,
      canPost: space.status === 'ACTIVE',
    });
    // origin: FE biết nhóm từ bài tuyển thì mờ nút chuyển quyền chủ (Q-F15-01).
    return { ...room, status: space.status, origin: originOf(space) };
  }

  static async update(id: string, userId: string, dto: UpdateSpaceDto) {
    await requireRole(id, userId, 'group.update');
    await prisma.space.update({ where: { id }, data: dto });
    return SpaceService.getRoom(id, userId);
  }

  /** Đóng Space thì tin tuyển của nó cũng ngừng nhận người. */
  static async close(id: string, userId: string) {
    await requireRole(id, userId, 'space.close');
    await prisma.$transaction([
      prisma.space.update({ where: { id }, data: { status: 'CLOSED', closedAt: new Date() } }),
      prisma.recruitment.updateMany({ where: { space: { id } }, data: { status: 'CLOSED' } }),
    ]);
    return SpaceService.getRoom(id, userId);
  }

  /** Nhóm chỉ có vài người nên trả cả danh sách, không chia trang. */
  static async listMembers(id: string, userId: string) {
    await requireRole(id, userId);
    const rows = await prisma.spaceMember.findMany({
      where: { spaceId: id, status: 'ACTIVE' },
      include: { user: { select: { fullName: true, profile: { select: { avatarUrl: true } } } } },
      orderBy: { joinedAt: 'asc' },
    });
    return rows.map((m) => ({
      id: m.userId,
      fullName: m.user.fullName,
      avatarUrl: m.user.profile?.avatarUrl ?? null,
      role: m.role,
      joinedAt: m.joinedAt,
    }));
  }

  static async changeRole(id: string, targetId: string, userId: string, dto: ChangeRoleDto) {
    const role = await requireRole(id, userId, 'member.changeRole');
    const key = await requireTarget(id, targetId, role);
    const updated = await prisma.spaceMember.update({ where: key, data: { role: dto.role } });
    return { id: updated.userId, role: updated.role };
  }

  static async kick(id: string, targetId: string, userId: string) {
    const role = await requireRole(id, userId, 'member.kick');
    const key = await requireTarget(id, targetId, role);
    await prisma.spaceMember.delete({ where: key });
    await syncSeatsOfSpace(id);
    await revokeSpaceChannels(id, targetId, 'KICKED');
  }

  /** Khác kick: giữ lại dòng thành viên với trạng thái BANNED để người này không được thêm vào lại. */
  static async ban(id: string, targetId: string, userId: string) {
    const role = await requireRole(id, userId, 'member.ban');
    const key = await requireTarget(id, targetId, role);
    await prisma.spaceMember.update({ where: key, data: { status: 'BANNED' } });
    await syncSeatsOfSpace(id);
    await revokeSpaceChannels(id, targetId, 'BANNED');
  }

  static async leave(id: string, userId: string) {
    const role = await requireRole(id, userId);
    if (role === 'OWNER') throw new BadRequestError('Chủ nhóm không thể rời nhóm. Bạn có thể chuyển quyền chủ hoặc đóng nhóm.');
    await prisma.spaceMember.delete({ where: { spaceId_userId: { spaceId: id, userId }, role: { not: 'OWNER' } } });
    await syncSeatsOfSpace(id);
    await revokeSpaceChannels(id, userId, 'LEFT');
  }

  static async listChannels(id: string, userId: string) {
    await requireRole(id, userId);
    return prisma.channel.findMany({
      where: { spaceId: id },
      select: CHANNEL_FIELDS,
      orderBy: ROOM_INCLUDE.channels.orderBy,
    });
  }

  static async createChannel(id: string, userId: string, dto: CreateChannelDto) {
    await requireRole(id, userId, 'channel.create');
    return prisma.channel.create({
      data: { spaceId: id, name: dto.name, createdById: userId },
      select: CHANNEL_FIELDS,
    });
  }
}