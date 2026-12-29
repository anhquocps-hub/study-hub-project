import { prisma } from '../db/client.js';
import type { TokenPayload } from '../types/auth.types.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { channelAccess } from './message.service.js';
import { emitToChannel } from './realtime.js';

type Actor = Pick<TokenPayload, 'userId' | 'role'>;

/** Kênh Space mà người này đọc được. Kênh cộng đồng và tin nhắn riêng không dùng mốc đọc theo kênh (Q-F13-02, Q-F13-04). */
async function readableSpaceId(channelId: string, actor: Actor) {
  const access = await channelAccess(channelId, actor);
  if (!access.canRead) throw new NotFoundError('Không tìm thấy kênh.');
  const { spaceId } = await prisma.channel.findUniqueOrThrow({ where: { id: channelId }, select: { spaceId: true } });
  if (!spaceId) throw new ForbiddenError('Chỉ kênh của nhóm mới có danh sách đã xem.');
  return spaceId;
}

/** F13: mốc "đã đọc tới" của từng người trong kênh Space. */
export class ReadService {
  /** BR-F13-05: mốc chỉ tăng. Trả về mốc hiện tại, dù lần gọi này có làm mốc tăng hay không. */
  static async mark(channelId: string, actor: Actor, messageId: string) {
    await readableSpaceId(channelId, actor);
    const target = await prisma.message.findUnique({ where: { id: messageId }, select: { seq: true, channelId: true } });
    if (!target || target.channelId !== channelId) {
      throw new BadRequestError('Tin nhắn không thuộc kênh này.', { messageId: 'Không hợp lệ.' });
    }

    const { userId } = actor;
    const key = { channelId_userId: { channelId, userId } };
    const result = await prisma.$transaction(async (tx) => {
      const created = await tx.channelRead.createMany({
        data: { channelId, userId, lastReadMessageId: messageId },
        skipDuplicates: true,
      });
      if (created.count > 0) return { messageId, advanced: true };

      // Khóa dòng rồi mới so sánh: hai tab cùng báo một lúc thì mốc không bị tab chậm kéo lùi.
      await tx.$queryRaw`SELECT 1 FROM channel_reads WHERE channel_id = ${channelId} AND user_id = ${userId} FOR UPDATE`;
      const current = await tx.channelRead.findUniqueOrThrow({
        where: key,
        select: { lastReadMessageId: true, lastReadMessage: { select: { seq: true } } },
      });
      if (current.lastReadMessage.seq >= target.seq) return { messageId: current.lastReadMessageId, advanced: false };
      await tx.channelRead.update({ where: key, data: { lastReadMessageId: messageId, readAt: new Date() } });
      return { messageId, advanced: true };
    });

    const view = { channelId, userId, messageId: result.messageId };
    if (result.advanced) emitToChannel(channelId, 'CHANNEL_READ', view);
    return view;
  }

  /** BR-F13-07: chỉ thành viên ACTIVE; người bị mời ra hoặc bị chặn biến mất khỏi danh sách. */
  static async list(channelId: string, actor: Actor) {
    const spaceId = await readableSpaceId(channelId, actor);
    const rows = await prisma.channelRead.findMany({
      where: { channelId, user: { spaceMemberships: { some: { spaceId, status: 'ACTIVE' } } } },
      orderBy: { readAt: 'desc' },
      select: {
        userId: true,
        lastReadMessageId: true,
        user: { select: { fullName: true, profile: { select: { avatarUrl: true } } } },
      },
    });
    return rows.map((row) => ({
      userId: row.userId,
      fullName: row.user.fullName,
      avatarUrl: row.user.profile?.avatarUrl ?? null,
      messageId: row.lastReadMessageId,
    }));
  }
}
