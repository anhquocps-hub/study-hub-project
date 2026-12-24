import { randomBytes } from 'node:crypto';
import { Prisma, type SpaceJoinSource } from '@prisma/client';
import { prisma } from '../db/client.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { CreateInviteLinkDto } from '../validations/space.validation.js';
import { FriendService, summarySelect } from './friend.service.js';
import { notifyUser } from './notification.service.js';
import { userSummary } from './post.service.js';
import { requireRole } from './space.service.js';

/** Số thành viên tối đa của một Space, tính cả owner. Chỉ chặn đường mời / link; bài tuyển có `maxMembers` riêng. */
export const SPACE_MEMBER_LIMIT = 50;

type Tx = Prisma.TransactionClient;

const DAY_MS = 24 * 60 * 60 * 1000;
const EXPIRES_IN_MS = { '1d': DAY_MS, '7d': 7 * DAY_MS, never: null } as const;

/**
 * Thêm một người vào Space qua lời mời hoặc link. Đã là thành viên thì không làm gì (trả false).
 * Space đóng: 400. Bị chặn: 403. Đủ người: 409.
 */
async function addMember(tx: Tx, spaceId: string, userId: string, via: Extract<SpaceJoinSource, 'INVITE' | 'LINK'>) {
  const space = await tx.space.findUnique({
    where: { id: spaceId },
    select: {
      status: true,
      members: { where: { userId }, select: { status: true } },
      _count: { select: { members: { where: { status: 'ACTIVE' } } } },
    },
  });
  if (!space) throw new NotFoundError('Không tìm thấy không gian nhóm.');
  if (space.status === 'CLOSED') throw new BadRequestError('Nhóm này đã đóng.');
  const current = space.members[0]?.status;
  if (current === 'ACTIVE') return false;
  if (current === 'BANNED') throw new ForbiddenError('Bạn đã bị chặn khỏi nhóm này.');
  if (space._count.members >= SPACE_MEMBER_LIMIT) {
    throw new ConflictError(`Nhóm đã đủ ${SPACE_MEMBER_LIMIT} thành viên.`).withCode('SPACE_FULL');
  }
  await tx.spaceMember.upsert({
    where: { spaceId_userId: { spaceId, userId } },
    update: { status: 'ACTIVE', role: 'MEMBER', joinedAt: new Date(), joinedVia: via },
    create: { spaceId, userId, role: 'MEMBER', joinedVia: via },
  });
  // Vào bằng link mà đang có lời mời chờ: coi như đã nhận lời mời.
  await tx.spaceInvite.updateMany({
    where: { spaceId, inviteeId: userId, status: 'PENDING' },
    data: { status: 'ACCEPTED', respondedAt: new Date() },
  });
  return true;
}

// ---------- Lời mời bạn bè ----------

export type InviteSkipReason = 'NOT_FRIEND' | 'ALREADY_MEMBER' | 'ALREADY_INVITED' | 'BANNED' | 'SPACE_FULL';
export type InviteCandidateState = 'AVAILABLE' | 'MEMBER' | 'INVITED' | 'BANNED';

const inviteInclude = {
  space: { select: { id: true, name: true, _count: { select: { members: { where: { status: 'ACTIVE' } } } } } },
  inviter: { select: summarySelect },
} satisfies Prisma.SpaceInviteInclude;

type InviteRow = Prisma.SpaceInviteGetPayload<{ include: typeof inviteInclude }>;

function toInviteView(row: InviteRow) {
  return {
    id: row.id,
    space: { id: row.space.id, name: row.space.name, memberCount: row.space._count.members },
    inviter: userSummary(row.inviter),
    createdAt: row.createdAt.toISOString(),
  };
}

export class SpaceInviteService {
  /** Bạn bè của người mời, kèm trạng thái với Space để hộp thoại mời biết ai chọn được. */
  static async candidates(spaceId: string, userId: string) {
    await requireRole(spaceId, userId, 'member.invite');
    const friends = await FriendService.listFriends(userId);
    const ids = friends.map((f) => f.user.id);
    const [members, invites] = await Promise.all([
      prisma.spaceMember.findMany({ where: { spaceId, userId: { in: ids } }, select: { userId: true, status: true } }),
      prisma.spaceInvite.findMany({ where: { spaceId, inviteeId: { in: ids }, status: 'PENDING' }, select: { inviteeId: true } }),
    ]);
    const memberState = new Map(members.map((m) => [m.userId, m.status]));
    const invited = new Set(invites.map((i) => i.inviteeId));
    return friends.map(({ user }) => {
      const status = memberState.get(user.id);
      const state: InviteCandidateState =
        status === 'ACTIVE' ? 'MEMBER' : status === 'BANNED' ? 'BANNED' : invited.has(user.id) ? 'INVITED' : 'AVAILABLE';
      return { user, state };
    });
  }

  /** Owner / Moderator mời bạn bè. Người không mời được thì bỏ qua và nói lý do, không làm hỏng cả lô. */
  static async invite(spaceId: string, userId: string, userIds: string[]) {
    await requireRole(spaceId, userId, 'member.invite');
    const targets = [...new Set(userIds)].filter((id) => id !== userId);
    const [space, friends, members, pending] = await Promise.all([
      prisma.space.findUniqueOrThrow({
        where: { id: spaceId },
        select: { name: true, _count: { select: { members: { where: { status: 'ACTIVE' } } } } },
      }),
      prisma.friendship.findMany({
        where: {
          status: 'ACCEPTED',
          OR: [
            { requesterId: userId, addresseeId: { in: targets } },
            { addresseeId: userId, requesterId: { in: targets } },
          ],
        },
        select: { requesterId: true, addresseeId: true },
      }),
      prisma.spaceMember.findMany({ where: { spaceId, userId: { in: targets } }, select: { userId: true, status: true } }),
      prisma.spaceInvite.findMany({ where: { spaceId, status: 'PENDING' }, select: { inviteeId: true } }),
    ]);
    const friendIds = new Set(friends.map((f) => (f.requesterId === userId ? f.addresseeId : f.requesterId)));
    const memberState = new Map(members.map((m) => [m.userId, m.status]));
    const pendingIds = new Set(pending.map((p) => p.inviteeId));
    let seatsLeft = SPACE_MEMBER_LIMIT - space._count.members - pendingIds.size;

    const invited: string[] = [];
    const skipped: { userId: string; reason: InviteSkipReason }[] = [];
    for (const target of targets) {
      const status = memberState.get(target);
      const reason: InviteSkipReason | null = !friendIds.has(target)
        ? 'NOT_FRIEND'
        : status === 'ACTIVE'
          ? 'ALREADY_MEMBER'
          : status === 'BANNED'
            ? 'BANNED'
            : pendingIds.has(target)
              ? 'ALREADY_INVITED'
              : seatsLeft <= 0
                ? 'SPACE_FULL'
                : null;
      if (reason) {
        skipped.push({ userId: target, reason });
        continue;
      }
      await prisma.spaceInvite.upsert({
        where: { spaceId_inviteeId: { spaceId, inviteeId: target } },
        update: { inviterId: userId, status: 'PENDING', createdAt: new Date(), respondedAt: null },
        create: { spaceId, inviterId: userId, inviteeId: target },
      });
      seatsLeft -= 1;
      invited.push(target);
      notifyUser(target, 'SPACE_INVITE_CREATED', userId, { spaceId, groupName: space.name });
    }
    return { invited, skipped };
  }

  /** Lời mời đang chờ của chính mình, ở các Space còn mở. */
  static async listMine(userId: string) {
    const rows = await prisma.spaceInvite.findMany({
      where: { inviteeId: userId, status: 'PENDING', space: { status: 'ACTIVE' } },
      include: inviteInclude,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toInviteView);
  }

  private static async requirePending(inviteId: string, userId: string) {
    const invite = await prisma.spaceInvite.findUnique({ where: { id: inviteId } });
    if (!invite || invite.inviteeId !== userId) throw new NotFoundError('Không tìm thấy lời mời.');
    if (invite.status !== 'PENDING') throw new ConflictError('Lời mời này không còn hiệu lực.').withCode('INVITE_NOT_PENDING');
    return invite;
  }

  static async accept(inviteId: string, userId: string) {
    const invite = await SpaceInviteService.requirePending(inviteId, userId);
    await prisma.$transaction(async (tx) => {
      await addMember(tx, invite.spaceId, userId, 'INVITE');
      await tx.spaceInvite.update({ where: { id: inviteId }, data: { status: 'ACCEPTED', respondedAt: new Date() } });
    });
    const space = await prisma.space.findUniqueOrThrow({ where: { id: invite.spaceId }, select: { name: true } });
    notifyUser(invite.inviterId, 'SPACE_INVITE_ACCEPTED', userId, { spaceId: invite.spaceId, groupName: space.name });
    return { spaceId: invite.spaceId };
  }

  static async decline(inviteId: string, userId: string) {
    await SpaceInviteService.requirePending(inviteId, userId);
    await prisma.spaceInvite.update({ where: { id: inviteId }, data: { status: 'DECLINED', respondedAt: new Date() } });
  }
}

// ---------- Link mời ----------

type LinkRow = Prisma.SpaceInviteLinkGetPayload<{ include: { createdBy: { select: { id: true; fullName: true } } } }>;

export type InviteLinkStatus = 'VALID' | 'EXPIRED' | 'REVOKED' | 'USED_UP' | 'SPACE_CLOSED';

function linkStatus(link: { expiresAt: Date | null; revokedAt: Date | null; maxUses: number | null; uses: number }, now = new Date()) {
  if (link.revokedAt) return 'REVOKED' as const;
  if (link.expiresAt && link.expiresAt <= now) return 'EXPIRED' as const;
  if (link.maxUses !== null && link.uses >= link.maxUses) return 'USED_UP' as const;
  return 'VALID' as const;
}

function toLinkView(row: LinkRow) {
  return {
    id: row.id,
    code: row.code,
    expiresAt: row.expiresAt?.toISOString() ?? null,
    maxUses: row.maxUses,
    uses: row.uses,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

const LINK_STATUS_MESSAGES: Record<Exclude<InviteLinkStatus, 'VALID'>, string> = {
  EXPIRED: 'Link mời đã hết hạn.',
  REVOKED: 'Link mời đã bị thu hồi.',
  USED_UP: 'Link mời đã hết lượt dùng.',
  SPACE_CLOSED: 'Nhóm này đã đóng.',
};

export class SpaceInviteLinkService {
  static async create(spaceId: string, userId: string, dto: CreateInviteLinkDto) {
    await requireRole(spaceId, userId, 'member.invite');
    const ms = EXPIRES_IN_MS[dto.expiresIn];
    const row = await prisma.spaceInviteLink.create({
      data: {
        spaceId,
        createdById: userId,
        code: randomBytes(6).toString('base64url'),
        expiresAt: ms === null ? null : new Date(Date.now() + ms),
        maxUses: dto.maxUses,
      },
      include: { createdBy: { select: { id: true, fullName: true } } },
    });
    return toLinkView(row);
  }

  /** Link còn dùng được, mới nhất trước. */
  static async list(spaceId: string, userId: string) {
    await requireRole(spaceId, userId, 'member.invite');
    const rows = await prisma.spaceInviteLink.findMany({
      where: { spaceId, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] },
      include: { createdBy: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.filter((row) => linkStatus(row) === 'VALID').map(toLinkView);
  }

  static async revoke(linkId: string, userId: string) {
    const link = await prisma.spaceInviteLink.findUnique({ where: { id: linkId }, select: { spaceId: true, revokedAt: true } });
    if (!link) throw new NotFoundError('Không tìm thấy link mời.');
    await requireRole(link.spaceId, userId, 'member.invite');
    if (!link.revokedAt) await prisma.spaceInviteLink.update({ where: { id: linkId }, data: { revokedAt: new Date() } });
  }

  /** Xem trước nhóm trước khi bấm "Tham gia". Link không còn dùng được vẫn trả 200 kèm `status` để FE nói rõ lý do. */
  static async preview(code: string, userId: string) {
    const link = await prisma.spaceInviteLink.findUnique({
      where: { code },
      include: {
        space: {
          select: {
            id: true,
            name: true,
            description: true,
            status: true,
            members: { where: { userId }, select: { status: true } },
            _count: { select: { members: { where: { status: 'ACTIVE' } } } },
          },
        },
      },
    });
    if (!link) throw new NotFoundError('Link mời không tồn tại.');
    const { space } = link;
    const membership = space.members[0]?.status ?? null;
    return {
      code,
      status: space.status === 'CLOSED' ? ('SPACE_CLOSED' as const) : linkStatus(link),
      space: { id: space.id, name: space.name, description: space.description, memberCount: space._count.members },
      membership: membership === 'ACTIVE' ? ('MEMBER' as const) : membership === 'BANNED' ? ('BANNED' as const) : ('NONE' as const),
    };
  }

  /** Vào nhóm bằng link. Đã là thành viên thì trả luôn `spaceId`, không tốn lượt. */
  static async join(code: string, userId: string) {
    return prisma.$transaction(async (tx) => {
      const link = await tx.spaceInviteLink.findUnique({
        where: { code },
        include: { space: { select: { status: true, members: { where: { userId }, select: { status: true } } } } },
      });
      if (!link) throw new NotFoundError('Link mời không tồn tại.');
      if (link.space.members[0]?.status === 'ACTIVE') return { spaceId: link.spaceId };
      const status: InviteLinkStatus = link.space.status === 'CLOSED' ? 'SPACE_CLOSED' : linkStatus(link);
      if (status !== 'VALID') throw new ConflictError(LINK_STATUS_MESSAGES[status]).withCode(`LINK_${status}`);
      const added = await addMember(tx, link.spaceId, userId, 'LINK');
      if (added) {
        // Điều kiện trên `uses` chặn hai người cùng dùng lượt cuối.
        const { count } = await tx.spaceInviteLink.updateMany({
          where: { id: link.id, ...(link.maxUses !== null && { uses: { lt: link.maxUses } }) },
          data: { uses: { increment: 1 } },
        });
        if (count === 0) throw new ConflictError(LINK_STATUS_MESSAGES.USED_UP).withCode('LINK_USED_UP');
      }
      return { spaceId: link.spaceId };
    });
  }
}
