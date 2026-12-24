import type { NotifyLevel } from '@prisma/client';
import { prisma } from '../db/client.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { emitToUser } from './realtime.js';

/**
 * Cài đặt thông báo tin nhắn theo nhóm (Space / cộng đồng) và việc báo tin mới tới từng người.
 * Thông báo chỉ hiện trong app (sự kiện GROUP_MESSAGE qua socket), không lưu vào chuông F11.
 */
export type GroupKind = 'SPACE' | 'COMMUNITY';

/** Chưa chỉnh gì: Space báo mọi tin; cộng đồng đông người chỉ báo khi được nhắc tên. */
export const DEFAULT_LEVEL: Record<GroupKind, NotifyLevel> = { SPACE: 'ALL', COMMUNITY: 'MENTIONS' };

/** "Tắt tiếng đến khi bật lại" lưu như một mốc rất xa. */
export const MUTE_FOREVER = new Date('9999-12-31T00:00:00.000Z');

const EXCERPT_LENGTH = 120;

const groupKey = (kind: GroupKind, id: string) => `${kind}:${id}`;

function parseKey(key: string): { kind: GroupKind; groupId: string } | null {
  const [kind, groupId] = key.split(':');
  return (kind === 'SPACE' || kind === 'COMMUNITY') && groupId ? { kind, groupId } : null;
}

async function isActiveMember(kind: GroupKind, groupId: string, userId: string) {
  const where = { userId, status: 'ACTIVE' as const };
  const member =
    kind === 'SPACE'
      ? await prisma.spaceMember.findFirst({ where: { ...where, spaceId: groupId } })
      : await prisma.communityMember.findFirst({ where: { ...where, communityId: groupId } });
  return member !== null;
}

function toSettingView(row: { groupKey: string; level: NotifyLevel; mutedUntil: Date | null }) {
  const key = parseKey(row.groupKey)!;
  return { ...key, level: row.level, mutedUntil: row.mutedUntil?.toISOString() ?? null };
}

export class NotificationSettingService {
  /** Mọi nhóm người dùng đã chỉnh; nhóm chưa có trong danh sách dùng DEFAULT_LEVEL. */
  static async listMine(userId: string) {
    const rows = await prisma.groupNotificationSetting.findMany({ where: { userId } });
    return rows.filter((row) => parseKey(row.groupKey)).map(toSettingView);
  }

  /**
   * Đổi mức thông báo và / hoặc tắt tiếng. `muteFor`: số phút, 'forever', null = bật lại tiếng,
   * undefined = giữ nguyên.
   */
  static async update(
    userId: string,
    kind: GroupKind,
    groupId: string,
    dto: { level?: NotifyLevel; muteFor?: number | 'forever' | null },
  ) {
    if (!(await isActiveMember(kind, groupId, userId))) {
      throw new NotFoundError(kind === 'SPACE' ? 'Không tìm thấy không gian nhóm.' : 'Không tìm thấy cộng đồng.');
    }
    const key = groupKey(kind, groupId);
    const current = await prisma.groupNotificationSetting.findUnique({ where: { userId_groupKey: { userId, groupKey: key } } });
    const level = dto.level ?? current?.level ?? DEFAULT_LEVEL[kind];
    let mutedUntil = current?.mutedUntil ?? null;
    if (dto.muteFor === null) mutedUntil = null;
    else if (dto.muteFor === 'forever') mutedUntil = MUTE_FOREVER;
    else if (typeof dto.muteFor === 'number') mutedUntil = new Date(Date.now() + dto.muteFor * 60_000);

    const row = await prisma.groupNotificationSetting.upsert({
      where: { userId_groupKey: { userId, groupKey: key } },
      create: { userId, groupKey: key, level, mutedUntil },
      update: { level, mutedUntil },
    });
    return toSettingView(row);
  }
}

interface NewMessage {
  channelId: string;
  messageId: string;
  authorId: string;
  authorName: string;
  content: string;
  hasAttachments: boolean;
  isSharedPost: boolean;
  mentionIds: string[];
}

/**
 * Báo tin mới trong Space / cộng đồng tới những người cần biết, theo cài đặt của từng người:
 * - đang tắt tiếng hoặc chọn "Không có gì": không báo;
 * - "Chỉ khi được nhắc": chỉ báo khi tin nhắc tên mình;
 * - "Tất cả tin nhắn": báo mọi tin.
 * Người gửi không nhận. Tin nhắn riêng không đi qua đây (đã có DIRECT_UPDATED).
 */
export async function notifyGroupMessage(message: NewMessage) {
  const channel = await prisma.channel.findUnique({
    where: { id: message.channelId },
    select: {
      name: true,
      spaceId: true,
      communityId: true,
      space: { select: { name: true } },
      community: { select: { name: true } },
    },
  });
  if (!channel) return;
  const kind: GroupKind | null = channel.spaceId ? 'SPACE' : channel.communityId ? 'COMMUNITY' : null;
  if (!kind) return;
  const groupId = (channel.spaceId ?? channel.communityId)!;
  const key = groupKey(kind, groupId);

  // Space ít người: xét mọi thành viên. Cộng đồng có thể rất đông: chỉ xét người đã bật "Tất cả" và người được nhắc.
  let candidates: string[];
  if (kind === 'SPACE') {
    const members = await prisma.spaceMember.findMany({ where: { spaceId: groupId, status: 'ACTIVE' }, select: { userId: true } });
    candidates = members.map((m) => m.userId);
  } else {
    const wantsAll = await prisma.groupNotificationSetting.findMany({ where: { groupKey: key, level: 'ALL' }, select: { userId: true } });
    const ids = [...new Set([...wantsAll.map((s) => s.userId), ...message.mentionIds])];
    const members = await prisma.communityMember.findMany({
      where: { communityId: groupId, status: 'ACTIVE', userId: { in: ids } },
      select: { userId: true },
    });
    candidates = members.map((m) => m.userId);
  }
  candidates = candidates.filter((id) => id !== message.authorId);
  if (candidates.length === 0) return;

  const settings = new Map(
    (await prisma.groupNotificationSetting.findMany({ where: { groupKey: key, userId: { in: candidates } } })).map((s) => [s.userId, s]),
  );
  const now = new Date();
  const excerpt =
    message.content.replace(/```|[*_~`]/g, '').replace(/\s+/g, ' ').trim().slice(0, EXCERPT_LENGTH) ||
    (message.isSharedPost ? 'Đã chia sẻ một bài viết' : message.hasAttachments ? 'Đã gửi tệp đính kèm' : '');
  const mentioned = new Set(message.mentionIds);

  for (const userId of candidates) {
    const setting = settings.get(userId);
    const level = setting?.level ?? DEFAULT_LEVEL[kind];
    const isMentioned = mentioned.has(userId);
    if (setting?.mutedUntil && setting.mutedUntil > now) continue;
    if (level === 'NONE' || (level === 'MENTIONS' && !isMentioned)) continue;
    emitToUser(userId, 'GROUP_MESSAGE', {
      kind,
      groupId,
      groupName: (channel.space ?? channel.community)!.name,
      channelId: message.channelId,
      channelName: channel.name,
      messageId: message.messageId,
      authorName: message.authorName,
      excerpt,
      mentioned: isMentioned,
    });
  }
}

/** Dùng ở controller: kind trên URL phải hợp lệ. */
export function parseGroupKind(raw: string): GroupKind {
  const kind = raw.toUpperCase();
  if (kind !== 'SPACE' && kind !== 'COMMUNITY') throw new BadRequestError('Loại nhóm không hợp lệ.');
  return kind;
}
