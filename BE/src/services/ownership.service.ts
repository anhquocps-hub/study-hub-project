import { Prisma, type GroupRole, type MembershipStatus } from '@prisma/client';
import { prisma } from '../db/client.js';
import { can } from '../policies/group.policy.js';
import { isBanned, type BanState } from '../policies/user.policy.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { Actor } from './community.service.js';
import { notifyUser } from './notification.service.js';
import { emitToGroup } from './realtime.js';

/** F15: chuyển quyền chủ cộng đồng và chủ Space tự tạo. */

interface MemberRow {
  userId: string;
  role: GroupRole;
  status: MembershipStatus;
  user: BanState;
}

/** Vai trò của những người vừa đổi, chủ mới đứng đầu. */
export interface TransferResult {
  members: { id: string; role: GroupRole }[];
}

const memberSelect = {
  userId: true,
  role: true,
  status: true,
  user: { select: { status: true, bannedUntil: true } },
} as const;

/** BR-F15-02: người nhận phải là thành viên đang hoạt động, tài khoản không bị khóa, và chưa phải là chủ. */
function checkRecipient(target: MemberRow | undefined) {
  if (target?.role === 'OWNER') throw new BadRequestError('Người này đang là chủ nhóm.').withCode('ALREADY_OWNER');
  if (target?.status === 'BANNED') throw new BadRequestError('Người này đã bị chặn khỏi nhóm.').withCode('USER_BANNED');
  if (target?.status !== 'ACTIVE') throw new BadRequestError('Người này không phải thành viên của nhóm.').withCode('NOT_MEMBER');
  if (isBanned(target.user)) throw new BadRequestError('Tài khoản của người này đang bị khóa.').withCode('USER_BANNED');
}

const resultOf = (newOwnerId: string, oldOwnerIds: string[]): TransferResult => ({
  members: [{ id: newOwnerId, role: 'OWNER' }, ...oldOwnerIds.map((id) => ({ id, role: 'MODERATOR' as const }))],
});

/** BR-F15-05: người đang mở kênh và mọi thành viên đang trực tuyến tải lại vai trò. */
async function announce(groupType: 'COMMUNITY' | 'SPACE', groupId: string) {
  const where = groupType === 'COMMUNITY' ? { communityId: groupId } : { spaceId: groupId };
  const [channels, members] = await Promise.all([
    prisma.channel.findMany({ where, select: { id: true } }),
    groupType === 'COMMUNITY'
      ? prisma.communityMember.findMany({ where: { communityId: groupId, status: 'ACTIVE' }, select: { userId: true } })
      : prisma.spaceMember.findMany({ where: { spaceId: groupId, status: 'ACTIVE' }, select: { userId: true } }),
  ]);
  emitToGroup(
    channels.map((c) => c.id),
    members.map((m) => m.userId),
    'GROUP_ROLE_CHANGED',
    { groupType, groupId },
  );
}

/** Quyền đã chuyển xong: báo realtime lỗi thì chỉ ghi log, không trả lỗi cho người dùng. */
function announceInBackground(groupType: 'COMMUNITY' | 'SPACE', groupId: string) {
  announce(groupType, groupId).catch((error: unknown) => console.error('[ownership] không báo được đổi vai trò', groupId, error));
}

export class OwnershipService {
  /** Chủ, hoặc Admin làm hộ khi chủ bị khóa / bỏ đi. `created_by_id` giữ nguyên (BR-F15-04). */
  static async transferCommunity(id: string, targetId: string, actor: Actor): Promise<TransferResult> {
    const { name, byAdmin, oldOwnerIds } = await prisma.$transaction(async (tx) => {
      // Khóa dòng cộng đồng: hai yêu cầu cùng lúc phải xếp hàng, yêu cầu sau đọc lại vai trò mới (BR-F15-03).
      await tx.$queryRaw(Prisma.sql`SELECT id FROM communities WHERE id = ${id} FOR UPDATE`);
      const community = await tx.community.findUnique({
        where: { id },
        select: {
          name: true,
          status: true,
          members: { where: { OR: [{ role: 'OWNER' }, { userId: { in: [actor.userId, targetId] } }] }, select: memberSelect },
        },
      });
      if (!community || community.status === 'ARCHIVED' || community.status === 'REJECTED') {
        throw new NotFoundError('Không tìm thấy cộng đồng.');
      }
      const me = community.members.find((m) => m.userId === actor.userId && m.status === 'ACTIVE');
      const isOwner = can(me?.role, 'group.transfer');
      if (!isOwner && actor.role !== 'ADMIN') throw new ForbiddenError('Chỉ chủ cộng đồng được chuyển quyền chủ.');
      checkRecipient(community.members.find((m) => m.userId === targetId));

      const owners = community.members.filter((m) => m.role === 'OWNER').map((m) => m.userId);
      await tx.communityMember.updateMany({ where: { communityId: id, role: 'OWNER' }, data: { role: 'MODERATOR' } });
      await promote(tx.communityMember.updateMany({
        where: { communityId: id, userId: targetId, status: 'ACTIVE' },
        data: { role: 'OWNER' },
      }));
      return { name: community.name, byAdmin: !isOwner, oldOwnerIds: owners };
    });

    // BR-F15-07: chưa có bảng nhật ký quản trị nên ghi ra log của server.
    if (byAdmin) {
      console.info(`[admin-audit] ${actor.userId} chuyển chủ cộng đồng ${id}: ${oldOwnerIds.join(', ') || '(không có)'} → ${targetId}`);
    }
    notifyUser(targetId, 'OWNERSHIP_TRANSFERRED', actor.userId, { communityId: id, groupName: name });
    announceInBackground('COMMUNITY', id);
    return resultOf(targetId, oldOwnerIds);
  }

  /** Chỉ chủ, và chỉ Space tự tạo: Space từ bài tuyển tính chỗ theo chủ bài (Q-F15-01). */
  static async transferSpace(id: string, targetId: string, userId: string): Promise<TransferResult> {
    const { name, oldOwnerIds } = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT id FROM spaces WHERE id = ${id} FOR UPDATE`);
      const space = await tx.space.findUnique({
        where: { id },
        select: {
          name: true,
          status: true,
          recruitmentId: true,
          members: { where: { OR: [{ role: 'OWNER' }, { userId: { in: [userId, targetId] } }] }, select: memberSelect },
        },
      });
      if (!space) throw new NotFoundError('Không tìm thấy Space.');
      const me = space.members.find((m) => m.userId === userId && m.status === 'ACTIVE');
      if (!me) throw new ForbiddenError('Bạn không phải thành viên của Space này.');
      if (!can(me.role, 'group.transfer')) throw new ForbiddenError('Chỉ chủ nhóm được chuyển quyền chủ.');
      if (space.status === 'CLOSED') throw new BadRequestError('Space này đã đóng.');
      if (space.recruitmentId) {
        throw new BadRequestError('Nhóm tạo từ bài tuyển chưa chuyển quyền chủ được.').withCode('RECRUITMENT_SPACE');
      }
      checkRecipient(space.members.find((m) => m.userId === targetId));

      const owners = space.members.filter((m) => m.role === 'OWNER').map((m) => m.userId);
      await tx.spaceMember.updateMany({ where: { spaceId: id, role: 'OWNER' }, data: { role: 'MODERATOR' } });
      await promote(tx.spaceMember.updateMany({
        where: { spaceId: id, userId: targetId, status: 'ACTIVE' },
        data: { role: 'OWNER' },
      }));
      await tx.space.update({ where: { id }, data: { ownerId: targetId } });
      return { name: space.name, oldOwnerIds: owners };
    });

    notifyUser(targetId, 'OWNERSHIP_TRANSFERRED', userId, { spaceId: id, groupName: name });
    announceInBackground('SPACE', id);
    return resultOf(targetId, oldOwnerIds);
  }
}

/** Người nhận vừa rời hoặc bị mời ra giữa chừng: hủy cả giao dịch, chủ cũ vẫn là chủ. */
async function promote(update: Promise<Prisma.BatchPayload>) {
  const { count } = await update;
  if (count === 0) throw new BadRequestError('Người này không phải thành viên của nhóm.').withCode('NOT_MEMBER');
}
