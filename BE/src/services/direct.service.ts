import { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { areFriends, pairKey, summarySelect } from './friend.service.js';
import { userSummary } from './post.service.js';
import { emitChannelRead, emitToUser } from './realtime.js';

/**
 * Nhắn tin riêng 1-1. Mỗi cuộc trò chuyện có một Channel riêng, nên đọc / gửi / sửa / xóa tin
 * và realtime đều đi qua Chat API sẵn có (/channels/:channelId/messages). Quyền: xem message.service channelAccess.
 */

const include = {
  userA: { select: summarySelect },
  userB: { select: summarySelect },
  channel: {
    select: {
      messages: {
        where: { deletedAt: null },
        orderBy: { seq: 'desc' },
        take: 1,
        select: { content: true, authorId: true, createdAt: true, sharedPostId: true, attachments: { select: { id: true } } },
      },
    },
  },
} satisfies Prisma.DirectConversationInclude;

type Row = Prisma.DirectConversationGetPayload<{ include: typeof include }>;

async function toView(row: Row, viewerId: string) {
  const isA = row.userAId === viewerId;
  const other = isA ? row.userB : row.userA;
  const readAt = isA ? row.readAtA : row.readAtB;
  const last = row.channel.messages[0] ?? null;
  return {
    id: row.id,
    channelId: row.channelId,
    user: userSummary(other),
    lastMessage: last && {
      // Tin chỉ có tệp đính kèm / chỉ chia sẻ bài: hiện nhãn thay cho nội dung rỗng
      content: last.content || (last.sharedPostId ? 'Đã chia sẻ một bài viết' : last.attachments.length ? 'Đã gửi tệp đính kèm' : ''),
      fromMe: last.authorId === viewerId,
      createdAt: last.createdAt.toISOString(),
    },
    unread: Boolean(last && last.authorId !== viewerId && (!readAt || last.createdAt > readAt)),
    canMessage: await areFriends(row.userAId, row.userBId),
  };
}

async function findMine(id: string, viewerId: string) {
  const row = await prisma.directConversation.findUnique({ where: { id }, include });
  if (!row || (row.userAId !== viewerId && row.userBId !== viewerId)) throw new NotFoundError('Không tìm thấy cuộc trò chuyện.');
  return row;
}

export class DirectService {
  /** Mới nhắn gần nhất lên đầu; cuộc trò chuyện chưa có tin nào nằm cuối. */
  static async list(viewerId: string) {
    const rows = await prisma.directConversation.findMany({
      where: { OR: [{ userAId: viewerId }, { userBId: viewerId }] },
      include,
      orderBy: [{ lastMessageAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    });
    return Promise.all(rows.map((row) => toView(row, viewerId)));
  }

  static async get(id: string, viewerId: string) {
    return toView(await findMine(id, viewerId), viewerId);
  }

  /** Mở (hoặc tạo lần đầu) cuộc trò chuyện với một người bạn. */
  static async open(viewerId: string, otherId: string) {
    if (viewerId === otherId) throw new ForbiddenError('Bạn không thể nhắn tin cho chính mình.');
    if (!(await areFriends(viewerId, otherId))) throw new ForbiddenError('Chỉ nhắn tin riêng được với bạn bè.');
    const key = pairKey(viewerId, otherId);
    const [userAId, userBId] = viewerId < otherId ? [viewerId, otherId] : [otherId, viewerId];
    const existing = await prisma.directConversation.findUnique({ where: { pairKey: key }, include });
    if (existing) return toView(existing, viewerId);
    try {
      const row = await prisma.directConversation.create({
        data: {
          pairKey: key,
          userA: { connect: { id: userAId } },
          userB: { connect: { id: userBId } },
          channel: { create: { name: `dm-${key}`, isDefault: true, createdById: viewerId } },
        },
        include,
      });
      return toView(row, viewerId);
    } catch (error) {
      // Hai người cùng mở lần đầu: lấy bản ghi bên kia vừa tạo
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return toView(await prisma.directConversation.findUniqueOrThrow({ where: { pairKey: key }, include }), viewerId);
      }
      throw error;
    }
  }

  /** Đánh dấu đã đọc tới tin mới nhất hiện có. */
  static async markRead(id: string, viewerId: string) {
    const { channelId } = await findMine(id, viewerId);
    const last = await prisma.message.findFirst({ where: { channelId }, orderBy: { seq: 'desc' }, select: { id: true, createdAt: true } });
    if (last) await DirectService.advanceRead(channelId, viewerId, last);
  }

  /**
   * F13: dời mốc đọc của một bên tới `message`, chỉ tăng (BR-F13-05). Lưu `createdAt` của tin thay vì giờ hiện tại,
   * để tin tới đúng lúc gọi API không bị tính là đã đọc.
   */
  static async advanceRead(channelId: string, viewerId: string, message: { id: string; createdAt: Date }) {
    const { userAId, userA, userB } = await prisma.directConversation.findUniqueOrThrow({
      where: { channelId },
      select: { userAId: true, userA: { select: summarySelect }, userB: { select: summarySelect } },
    });
    const isA = userAId === viewerId;
    const at = message.createdAt;
    const { count } = isA
      ? await prisma.directConversation.updateMany({
          where: { channelId, OR: [{ readAtA: null }, { readAtA: { lt: at } }] },
          data: { readAtA: at },
        })
      : await prisma.directConversation.updateMany({
          where: { channelId, OR: [{ readAtB: null }, { readAtB: { lt: at } }] },
          data: { readAtB: at },
        });
    if (count === 0) return;
    const { id, fullName, avatarUrl } = userSummary(isA ? userA : userB);
    emitChannelRead(channelId, { id, fullName, avatarUrl }, message.id);
  }

  /** F13: mốc đọc của hai bên, đổi từ giờ sang tin mới nhất đã đọc. */
  static async listReads(channelId: string) {
    const row = await prisma.directConversation.findUniqueOrThrow({
      where: { channelId },
      select: { readAtA: true, readAtB: true, userA: { select: summarySelect }, userB: { select: summarySelect } },
    });
    const sides = [
      { user: row.userA, readAt: row.readAtA },
      { user: row.userB, readAt: row.readAtB },
    ];
    const items = await Promise.all(
      sides.map(async ({ user, readAt }) => {
        if (!readAt) return [];
        const message = await prisma.message.findFirst({
          where: { channelId, createdAt: { lte: readAt } },
          orderBy: { seq: 'desc' },
          select: { id: true },
        });
        const { id, fullName, avatarUrl } = userSummary(user);
        return message ? [{ user: { id, fullName, avatarUrl }, messageId: message.id }] : [];
      }),
    );
    return items.flat();
  }

  /** Gọi sau khi một tin được lưu trong kênh 1-1: cập nhật thứ tự danh sách và báo cho cả hai người. */
  static async touch(channelId: string, at: Date) {
    const row = await prisma.directConversation.update({
      where: { channelId },
      data: { lastMessageAt: at },
      select: { id: true, userAId: true, userBId: true },
    });
    for (const userId of [row.userAId, row.userBId]) emitToUser(userId, 'DIRECT_UPDATED', { conversationId: row.id });
  }
}
