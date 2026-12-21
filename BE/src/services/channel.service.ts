import { prisma } from '../db/client.js';
import { can, canDeleteChannel } from '../policies/group.policy.js';
import { revokeChannels } from './realtime.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { UpdateChannelDto } from '../validations/space.validation.js';

export const CHANNEL_FIELDS = { id: true, name: true, position: true, isDefault: true };

export class ChannelService {
  /**
   * Người này là gì trong Space hoặc cộng đồng chứa kênh? Chat API cũng hỏi quyền qua đây.
   * role null = người ngoài; isOpen false = nhóm đã đóng, không ai thay đổi được gì.
   */
  static async getAccess(channelId: string, userId: string) {
    const group = {
      select: { status: true, members: { where: { userId, status: 'ACTIVE' as const }, select: { role: true } } },
    };
    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      include: { space: group, community: group },
    });
    if (!channel) throw new NotFoundError('Không tìm thấy kênh.');
    const parent = channel.space ?? channel.community;
    return { channel, role: parent?.members[0]?.role ?? null, isOpen: parent?.status === 'ACTIVE' };
  }

  static async update(id: string, userId: string, dto: UpdateChannelDto) {
    const { role, isOpen } = await ChannelService.getAccess(id, userId);
    if (!can(role, 'channel.update')) throw new ForbiddenError();
    if (!isOpen) throw new BadRequestError('Nhóm này không còn hoạt động.');
    return prisma.channel.update({ where: { id }, data: dto, select: CHANNEL_FIELDS });
  }

  static async remove(id: string, userId: string) {
    const { channel, role, isOpen } = await ChannelService.getAccess(id, userId);
    if (!canDeleteChannel(role, channel, userId)) throw new ForbiddenError('Bạn không thể xóa kênh này.');
    if (!isOpen) throw new BadRequestError('Nhóm này không còn hoạt động.');
    await prisma.channel.delete({ where: { id } });
    revokeChannels(null, [id], 'CHANNEL_DELETED');
  }
}