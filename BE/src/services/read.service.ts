import { prisma } from '../db/client.js';
import type { TokenPayload } from '../types/auth.types.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { DirectService } from './direct.service.js';
import { channelAccess } from './message.service.js';
import { emitChannelRead, type Reader } from './realtime.js';

type Actor = Pick<TokenPayload, 'userId' | 'role'>;

const readerSelect = { id: true, fullName: true, profile: { select: { avatarUrl: true } } } as const;
const toReader = (user: { id: string; fullName: string; profile: { avatarUrl: string | null } | null }): Reader => ({
  id: user.id,
  fullName: user.fullName,
  avatarUrl: user.profile?.avatarUrl ?? null,
});

async function readable(channelId: string, actor: Actor) {
  const access = await channelAccess(channelId, actor);
  if (!access.canRead) throw new NotFoundError('Không tìm thấy kênh.');
  return access;
}

/** F13: mốc đọc của từng người theo kênh (specs/F13-typing-read-receipt). */
export class ReadService {
  /** BR-F13-05: người xem đã đọc tới `messageId`. Tin cũ hơn mốc hiện tại thì không đổi gì. */
  static async mark(channelId: string, actor: Actor, messageId: string) {
    const access = await readable(channelId, actor);
    if (!access.isDirect && !access.spaceId) throw new BadRequestError('Kênh này không có tính năng đã xem.');
    const message = await prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, channelId: true, createdAt: true, seq: true },
    });
    if (message?.channelId !== channelId) {
      throw new BadRequestError('Tin không thuộc kênh này.', { messageId: 'Không hợp lệ.' });
    }
    if (access.isDirect) return DirectService.advanceRead(channelId, actor.userId, message);

    // So sánh và ghi trong một câu lệnh: hai tab báo cùng lúc cũng không làm mốc lùi.
    const changed = await prisma.$executeRaw`
      INSERT INTO channel_reads (channel_id, user_id, last_read_message_id, last_read_seq)
      VALUES (${channelId}, ${actor.userId}, ${message.id}, ${message.seq})
      ON CONFLICT (channel_id, user_id) DO UPDATE
      SET last_read_message_id = EXCLUDED.last_read_message_id,
          last_read_seq = EXCLUDED.last_read_seq,
          read_at = CURRENT_TIMESTAMP
      WHERE channel_reads.last_read_seq < EXCLUDED.last_read_seq`;
    if (changed === 0) return;
    const user = await prisma.user.findUniqueOrThrow({ where: { id: actor.userId }, select: readerSelect });
    emitChannelRead(channelId, toReader(user), message.id);
  }

  static async list(channelId: string, actor: Actor) {
    const access = await readable(channelId, actor);
    if (access.isDirect) return { items: await DirectService.listReads(channelId) };
    if (!access.spaceId) return { items: [] };
    // BR-F13-07: người đã rời hoặc bị mời ra không còn trong danh sách.
    const rows = await prisma.channelRead.findMany({
      where: { channelId, user: { spaceMemberships: { some: { spaceId: access.spaceId, status: 'ACTIVE' } } } },
      orderBy: { readAt: 'asc' },
      select: { lastReadMessageId: true, user: { select: readerSelect } },
    });
    return { items: rows.map((row) => ({ user: toReader(row.user), messageId: row.lastReadMessageId })) };
  }
}
