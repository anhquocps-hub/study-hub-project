import type { GroupRole, Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import { can, canManageMember, type GroupAction } from '../policies/group.policy.js';
import { ROOM_INCLUDE, toChatRoom } from '../utils/chat-room.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { ChangeRoleDto, CreateChannelDto, UpdateSpaceDto } from '../validations/space.validation.js';
import { CHANNEL_FIELDS } from './channel.service.js';
import { syncSeatsOfSpace } from './membership.service.js';
import { revokeChannels, type RevokeReason } from './realtime.js';

/** BR-F09-05: người vừa mất tư cách thành viên không nhận thêm sự kiện của các kênh trong Space. */
async function revokeSpaceChannels(spaceId: string, userId: string, reason: RevokeReason) {
  const channels = await prisma.channel.findMany({ where: { spaceId }, select: { id: true } });
  revokeChannels(userId, channels.map((c) => c.id), reason);
}

const BADGE = { text: 'Nhóm', tone: 'accent' as const };

/**
 * Câu hỏi đầu tiên của mọi thao tác. Có Space không (404)? Là thành viên không (403)?
 * Có action thì hỏi thêm: đủ quyền không (403)? Space còn mở không (400)?
 */
async function requireRole(spaceId: string, userId: string, action?: GroupAction): Promise<GroupRole> {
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

/** Người sắp bị kick, cấm hoặc đổi vai trò: phải đang là thành viên và có cấp thấp hơn người thực hiện. */
async function requireTarget(spaceId: string, targetId: string, actorRole: GroupRole) {
  const key = { spaceId_userId: { spaceId, userId: targetId } };
  const target = await prisma.spaceMember.findUnique({ where: key });
  if (target?.status !== 'ACTIVE') throw new NotFoundError('Không tìm thấy thành viên phù hợp.');
  if (!canManageMember(actorRole, target.role)) throw new ForbiddenError();
  return key;
}

/** Đóng Space thì tin tuyển của nó cũng ngừng nhận người. Trả về false nếu Space đã đóng từ trước. */
export async function closeSpace(tx: Prisma.TransactionClient, id: string): Promise<boolean> {
  const { count } = await tx.space.updateMany({
    where: { id, status: 'ACTIVE' },
    data: { status: 'CLOSED', closedAt: new Date() },
  });
  await tx.recruitment.updateMany({ where: { space: { id } }, data: { status: 'CLOSED' } });
  return count > 0;
}

export class SpaceService {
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
    return { ...room, status: space.status };
  }

  static async update(id: string, userId: string, dto: UpdateSpaceDto) {
    await requireRole(id, userId, 'group.update');
    await prisma.space.update({ where: { id }, data: dto });
    return SpaceService.getRoom(id, userId);
  }

  static async close(id: string, userId: string) {
    await requireRole(id, userId, 'space.close');
    await prisma.$transaction((tx) => closeSpace(tx, id));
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
    if (role === 'OWNER') throw new BadRequestError('Chủ nhóm không thể rời nhóm. Bạn có thể đóng nhóm.');
    await prisma.spaceMember.delete({ where: { spaceId_userId: { spaceId: id, userId } } });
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