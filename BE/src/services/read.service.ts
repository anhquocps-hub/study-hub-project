import { prisma } from '../db/client.js';
import type { TokenPayload } from '../types/auth.types.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { DirectService } from './direct.service.js';
import { channelAccess } from './message.service.js';

type Actor = Pick<TokenPayload, 'userId' | 'role'>;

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
    if (!access.isDirect) throw new BadRequestError('Kênh này không có tính năng đã xem.');
    const message = await prisma.message.findUnique({
      where: { id: messageId },
      select: { id: true, channelId: true, createdAt: true },
    });
    if (message?.channelId !== channelId) {
      throw new BadRequestError('Tin không thuộc kênh này.', { messageId: 'Không hợp lệ.' });
    }
    await DirectService.advanceRead(channelId, actor.userId, message);
  }

  static async list(channelId: string, actor: Actor) {
    const access = await readable(channelId, actor);
    return { items: access.isDirect ? await DirectService.listReads(channelId) : [] };
  }
}
