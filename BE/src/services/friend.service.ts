import { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { notifyUser } from './notification.service.js';
import { userSummary } from './post.service.js';
import { emitToUser } from './realtime.js';

/** Khóa cặp không phân biệt chiều: mỗi cặp người dùng chỉ một lời mời / một quan hệ bạn bè. */
export function pairKey(a: string, b: string) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

export const summarySelect = {
  id: true,
  fullName: true,
  university: { select: { name: true } },
  profile: { select: { avatarUrl: true } },
} satisfies Prisma.UserSelect;

const include = {
  requester: { select: summarySelect },
  addressee: { select: summarySelect },
} satisfies Prisma.FriendshipInclude;

type Row = Prisma.FriendshipGetPayload<{ include: typeof include }>;

/** Quan hệ của người xem với một người khác, nhìn từ phía người xem. */
export type FriendStatus = 'NONE' | 'OUTGOING' | 'INCOMING' | 'FRIENDS';

function statusFor(row: { status: string; requesterId: string } | null, viewerId: string): FriendStatus {
  if (!row) return 'NONE';
  if (row.status === 'ACCEPTED') return 'FRIENDS';
  return row.requesterId === viewerId ? 'OUTGOING' : 'INCOMING';
}

function toRequest(row: Row, viewerId: string) {
  const other = row.requesterId === viewerId ? row.addressee : row.requester;
  return { id: row.id, user: userSummary(other), createdAt: row.createdAt.toISOString() };
}

async function findActiveUser(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
  if (!user || user.status === 'BANNED') throw new NotFoundError('Không tìm thấy người dùng.');
  return user;
}

/** Báo cho cả hai bên để nút kết bạn / danh sách bạn bè cập nhật ngay. */
function emitChanged(a: string, b: string) {
  emitToUser(a, 'FRIENDSHIP_CHANGED', { userId: b });
  emitToUser(b, 'FRIENDSHIP_CHANGED', { userId: a });
}

export async function areFriends(a: string, b: string) {
  const row = await prisma.friendship.findUnique({ where: { pairKey: pairKey(a, b) }, select: { status: true } });
  return row?.status === 'ACCEPTED';
}

export class FriendService {
  static async status(viewerId: string, otherId: string) {
    const row = await prisma.friendship.findUnique({ where: { pairKey: pairKey(viewerId, otherId) } });
    return { status: statusFor(row, viewerId), requestId: row?.status === 'PENDING' ? row.id : null };
  }

  /** Gửi lời mời. Nếu người kia đã mời mình trước thì chấp nhận luôn. */
  static async request(viewerId: string, otherId: string) {
    if (viewerId === otherId) throw new BadRequestError('Bạn không thể kết bạn với chính mình.');
    await findActiveUser(otherId);
    const key = pairKey(viewerId, otherId);
    const existing = await prisma.friendship.findUnique({ where: { pairKey: key } });
    if (existing?.status === 'ACCEPTED') throw new ConflictError('Hai bạn đã là bạn bè.');
    if (existing && existing.requesterId === viewerId) throw new ConflictError('Bạn đã gửi lời mời kết bạn rồi.');
    if (existing) return FriendService.accept(existing.id, viewerId);

    try {
      await prisma.friendship.create({ data: { pairKey: key, requesterId: viewerId, addresseeId: otherId } });
    } catch (error) {
      // Hai người bấm cùng lúc: bản ghi kia vừa được tạo
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictError('Đã có lời mời kết bạn giữa hai bạn.');
      }
      throw error;
    }
    notifyUser(otherId, 'FRIEND_REQUEST_CREATED', viewerId);
    emitChanged(viewerId, otherId);
    return FriendService.status(viewerId, otherId);
  }

  static async accept(requestId: string, viewerId: string) {
    const row = await prisma.friendship.findUnique({ where: { id: requestId } });
    if (!row || row.status !== 'PENDING') throw new NotFoundError('Lời mời kết bạn không còn.');
    if (row.addresseeId !== viewerId) throw new ForbiddenError('Chỉ người nhận mới chấp nhận được lời mời.');
    await prisma.friendship.update({ where: { id: requestId }, data: { status: 'ACCEPTED', acceptedAt: new Date() } });
    notifyUser(row.requesterId, 'FRIEND_REQUEST_ACCEPTED', viewerId);
    emitChanged(viewerId, row.requesterId);
    return FriendService.status(viewerId, row.requesterId);
  }

  /** Người nhận từ chối, hoặc người gửi hủy lời mời: xóa để sau này gửi lại được. */
  static async removeRequest(requestId: string, viewerId: string) {
    const row = await prisma.friendship.findUnique({ where: { id: requestId } });
    if (!row || row.status !== 'PENDING') throw new NotFoundError('Lời mời kết bạn không còn.');
    if (row.addresseeId !== viewerId && row.requesterId !== viewerId) throw new ForbiddenError();
    await prisma.friendship.delete({ where: { id: requestId } });
    emitChanged(row.requesterId, row.addresseeId);
  }

  static async unfriend(viewerId: string, otherId: string) {
    const row = await prisma.friendship.findUnique({ where: { pairKey: pairKey(viewerId, otherId) } });
    if (row?.status !== 'ACCEPTED') throw new NotFoundError('Hai bạn chưa là bạn bè.');
    await prisma.friendship.delete({ where: { id: row.id } });
    emitChanged(viewerId, otherId);
  }

  static async listFriends(viewerId: string) {
    const rows = await prisma.friendship.findMany({
      where: { status: 'ACCEPTED', OR: [{ requesterId: viewerId }, { addresseeId: viewerId }] },
      include,
      orderBy: { acceptedAt: 'desc' },
    });
    return rows.map((row) => {
      const other = row.requesterId === viewerId ? row.addressee : row.requester;
      return { user: userSummary(other), since: (row.acceptedAt ?? row.createdAt).toISOString() };
    });
  }

  static async listRequests(viewerId: string) {
    const rows = await prisma.friendship.findMany({
      where: { status: 'PENDING', OR: [{ requesterId: viewerId }, { addresseeId: viewerId }] },
      include,
      orderBy: { createdAt: 'desc' },
    });
    return {
      incoming: rows.filter((row) => row.addresseeId === viewerId).map((row) => toRequest(row, viewerId)),
      outgoing: rows.filter((row) => row.requesterId === viewerId).map((row) => toRequest(row, viewerId)),
    };
  }
}
