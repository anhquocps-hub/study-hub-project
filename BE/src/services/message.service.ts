import { randomUUID } from 'node:crypto';
import { Prisma, type GroupRole } from '@prisma/client';
import { prisma } from '../db/client.js';
import { can } from '../policies/group.policy.js';
import { canReadChat } from '../policies/community.policy.js';
import type { TokenPayload } from '../types/auth.types.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError, TooManyRequestsError } from '../utils/errors.js';
import type { ListMessagesQuery, SendMessageDto } from '../validations/message.validation.js';
import type { SharePostDto } from '../validations/post.validation.js';
import { CommunityService } from './community.service.js';
import { DirectService } from './direct.service.js';
import { notifyGroupMessage } from './group-notify.service.js';
import { areFriends } from './friend.service.js';
import { findVisiblePost, loadViewer, toAttachment, userSummary } from './post.service.js';
import { emitMessageEvent, emitToChannel, setReadCheck, setTypingCheck } from './realtime.js';

type Actor = Pick<TokenPayload, 'userId' | 'role'>;

const NOT_FOUND = 'Không tìm thấy kênh.';
const MESSAGE_NOT_FOUND = 'Không tìm thấy tin nhắn.';
const EXCERPT_LENGTH = 100;
/** Mỗi kênh ghim tối đa 3 tin. */
export const MAX_PINNED_MESSAGES = 3;

interface ChannelAccess {
  channelId: string;
  canRead: boolean;
  /** BR-F09-02: thành viên ACTIVE và nhóm còn hoạt động. */
  canWrite: boolean;
  role: GroupRole | null;
  /** Vai trò của từng người trong Space / community chứa kênh: để hiện nhãn `authorRole`. */
  rolesOf: (userIds: string[]) => Promise<Map<string, GroupRole>>;
  /** Kênh của cuộc trò chuyện 1-1 (nhắn tin riêng). */
  isDirect?: boolean;
}

/** BR-F09-01, BR-F09-02: ai đọc, ai gửi được kênh này. */
export async function channelAccess(channelId: string, actor: Actor): Promise<ChannelAccess> {
  const channel = await prisma.channel.findUnique({
    where: { id: channelId },
    select: {
      id: true,
      spaceId: true,
      communityId: true,
      space: { select: { status: true, members: { where: { userId: actor.userId }, select: { role: true, status: true } } } },
      community: { select: { status: true, members: { where: { userId: actor.userId }, select: { role: true, status: true } } } },
      direct: { select: { userAId: true, userBId: true } },
    },
  });
  if (!channel) throw new NotFoundError(NOT_FOUND);

  // Nhắn tin riêng: chỉ hai người trong cuộc đọc được; gửi được khi vẫn còn là bạn bè.
  if (channel.direct) {
    const { userAId, userBId } = channel.direct;
    const participant = actor.userId === userAId || actor.userId === userBId;
    return {
      channelId,
      canRead: participant,
      canWrite: participant && (await areFriends(userAId, userBId)),
      role: null,
      rolesOf: async () => new Map(),
      isDirect: true,
    };
  }

  if (channel.space && channel.spaceId) {
    const spaceId = channel.spaceId;
    const member = channel.space.members[0];
    const active = member?.status === 'ACTIVE';
    return {
      channelId,
      canRead: active,
      canWrite: active && channel.space.status === 'ACTIVE',
      role: active ? member.role : null,
      rolesOf: async (userIds) => {
        const rows = await prisma.spaceMember.findMany({
          where: { spaceId, userId: { in: userIds }, status: 'ACTIVE' },
          select: { userId: true, role: true },
        });
        return new Map(rows.map((r) => [r.userId, r.role]));
      },
    };
  }

  const communityId = channel.communityId!;
  // getView ném 404 cho cộng đồng bị ẩn / chưa duyệt; canReadChat lo phần xem trước (F03).
  const view = await CommunityService.getView(communityId, actor).catch(() => null);
  const member = channel.community?.members[0];
  const active = member?.status === 'ACTIVE';
  return {
    channelId,
    canRead: view !== null && canReadChat(view),
    canWrite: view !== null && active && channel.community?.status === 'ACTIVE',
    role: active ? member.role : null,
    rolesOf: async (userIds) => {
      const rows = await prisma.communityMember.findMany({
        where: { communityId, userId: { in: userIds }, status: 'ACTIVE' },
        select: { userId: true, role: true },
      });
      return new Map(rows.map((r) => [r.userId, r.role]));
    },
  };
}

async function readableChannel(channelId: string, actor: Actor) {
  const access = await channelAccess(channelId, actor);
  if (!access.canRead) throw new NotFoundError(NOT_FOUND);
  return access;
}

// Socket hỏi quyền đọc qua đây (channel:join).
setReadCheck(async (channelId, userId) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true, status: true } });
  if (!user || user.status === 'BANNED') return false;
  return (await channelAccess(channelId, { userId, role: user.role })).canRead;
});

// BR-F13-02: quyền như channel:join. Riêng kênh cộng đồng cần quyền gửi tin, vì người chưa tham gia cũng xem trước được.
setTypingCheck(async (channelId, userId) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { fullName: true, role: true, status: true } });
  if (!user || user.status === 'BANNED') return null;
  const channel = await prisma.channel.findUnique({ where: { id: channelId }, select: { communityId: true } });
  if (!channel) return null;
  const access = await channelAccess(channelId, { userId, role: user.role });
  return (channel.communityId ? access.canWrite : access.canRead) ? user.fullName : null;
});

const authorSelect = {
  id: true,
  fullName: true,
  university: { select: { name: true } },
  profile: { select: { avatarUrl: true } },
} as const;

const messageInclude = {
  author: { select: authorSelect },
  attachments: { orderBy: { position: 'asc' } },
  replyTo: { select: { id: true, content: true, deletedAt: true, author: { select: { fullName: true } } } },
  mentions: { orderBy: { position: 'asc' }, select: { user: { select: { id: true, fullName: true } } } },
  sharedPost: {
    select: {
      id: true,
      type: true,
      title: true,
      content: true,
      deletedAt: true,
      author: { select: { fullName: true, profile: { select: { avatarUrl: true } } } },
      attachments: { where: { kind: 'IMAGE' }, orderBy: { position: 'asc' }, take: 1 },
    },
  },
} satisfies Prisma.MessageInclude;

const SHARED_EXCERPT_LENGTH = 200;

type MessageRow = Prisma.MessageGetPayload<{ include: typeof messageInclude }>;

/** Thẻ xem trước của bài được chia sẻ trong tin. Bài đã xóa: chỉ còn id và isDeleted. */
function toSharedPost(post: NonNullable<MessageRow['sharedPost']>) {
  const isDeleted = post.deletedAt !== null;
  const image = post.attachments[0];
  return {
    id: post.id,
    type: post.type,
    title: isDeleted ? null : post.title,
    excerpt: isDeleted ? '' : post.content.slice(0, SHARED_EXCERPT_LENGTH),
    authorName: isDeleted ? '' : post.author.fullName,
    authorAvatarUrl: isDeleted ? null : (post.author.profile?.avatarUrl ?? null),
    imageUrl: !isDeleted && image ? `/files/${image.storedName}` : null,
    isDeleted,
  };
}

/** Đúng schema `Message` của openapi. `viewerId` quyết định có trả `clientId` hay không. */
function toMessage(row: MessageRow, viewerId: string | null, roles: Map<string, GroupRole>) {
  const isDeleted = row.deletedAt !== null;
  return {
    id: row.id,
    channelId: row.channelId,
    clientId: row.authorId === viewerId ? row.clientId : null,
    author: userSummary(row.author),
    authorRole: roles.get(row.authorId) ?? null,
    content: isDeleted ? '' : row.content,
    attachments: isDeleted ? [] : row.attachments.map(toAttachment),
    replyTo: row.replyTo && {
      id: row.replyTo.id,
      authorName: row.replyTo.author.fullName,
      excerpt: row.replyTo.deletedAt ? '' : row.replyTo.content.slice(0, EXCERPT_LENGTH),
      isDeleted: row.replyTo.deletedAt !== null,
    },
    sharedPost: isDeleted || !row.sharedPost ? null : toSharedPost(row.sharedPost),
    mentions: isDeleted ? [] : row.mentions.map((m) => m.user),
    isEdited: row.editedAt !== null,
    isDeleted,
    pinnedAt: row.pinnedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function viewsOf(rows: MessageRow[], viewerId: string, access: ChannelAccess) {
  const roles = await access.rolesOf([...new Set(rows.map((r) => r.authorId))]);
  return rows.map((row) => toMessage(row, viewerId, roles));
}

/** Phát MESSAGE_CREATED / MESSAGE_UPDATED: người gửi nhận bản có clientId, người khác không. */
async function broadcast(type: 'MESSAGE_CREATED' | 'MESSAGE_UPDATED', row: MessageRow, access: ChannelAccess) {
  const roles = await access.rolesOf([row.authorId]);
  emitMessageEvent(type, row.channelId, row.authorId, toMessage(row, row.authorId, roles), toMessage(row, null, roles));
}

// BR-F09-14: 10 tin / 10 giây / người, trên toàn hệ thống. Giữ trong bộ nhớ (một tiến trình BE).
const RATE_WINDOW_MS = 10_000;
const RATE_MAX = 10;
const sentAt = new Map<string, number[]>();

function checkRate(userId: string) {
  const now = Date.now();
  const recent = (sentAt.get(userId) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX) {
    sentAt.set(userId, recent);
    throw new TooManyRequestsError('Bạn gửi quá nhanh, thử lại sau giây lát.').withCode('RATE_LIMITED');
  }
  recent.push(now);
  sentAt.set(userId, recent);
}

async function findMessage(messageId: string) {
  const row = await prisma.message.findUnique({ where: { id: messageId }, include: messageInclude });
  if (!row) throw new NotFoundError(MESSAGE_NOT_FOUND);
  return row;
}

export class MessageService {
  /** BR-F09-12, BR-F09-13: trang mới nhất, cũ hơn (`before`) hoặc mới hơn (`after`); luôn trả cũ → mới. */
  static async list(channelId: string, actor: Actor, query: ListMessagesQuery) {
    const access = await readableChannel(channelId, actor);
    const cursorId = query.before ?? query.after;
    let cursorSeq: number | null = null;
    if (cursorId) {
      const cursor = await prisma.message.findUnique({ where: { id: cursorId }, select: { seq: true, channelId: true } });
      if (!cursor || cursor.channelId !== channelId) {
        throw new BadRequestError('Tin mốc không thuộc kênh này.', { [query.before ? 'before' : 'after']: 'Không hợp lệ.' });
      }
      cursorSeq = cursor.seq;
    }

    const forward = Boolean(query.after);
    const rows = await prisma.message.findMany({
      where: {
        channelId,
        ...(cursorSeq !== null && { seq: forward ? { gt: cursorSeq } : { lt: cursorSeq } }),
      },
      orderBy: { seq: forward ? 'asc' : 'desc' },
      take: query.limit + 1,
      include: messageInclude,
    });
    const hasMore = rows.length > query.limit;
    const page = rows.slice(0, query.limit);
    if (!forward) page.reverse();
    return { items: await viewsOf(page, actor.userId, access), hasMore };
  }

  /** Tin đã ghim của kênh (tối đa 3), ghim trước đứng trước. */
  static async listPins(channelId: string, actor: Actor) {
    const access = await readableChannel(channelId, actor);
    const rows = await prisma.message.findMany({
      where: { channelId, deletedAt: null, pinnedAt: { not: null } },
      orderBy: [{ pinnedAt: 'asc' }, { seq: 'asc' }],
      include: messageInclude,
    });
    return { items: await viewsOf(rows, actor.userId, access) };
  }

  /**
   * Owner / Moderator ghim / bỏ ghim một tin trong kênh Space hoặc cộng đồng (không có ở tin nhắn riêng).
   * Tối đa MAX_PINNED_MESSAGES mỗi kênh: khóa dòng kênh để hai lần ghim cùng lúc không vượt giới hạn.
   * Phát MESSAGE_UPDATED để mọi người trong kênh cập nhật thanh tin ghim.
   */
  static async setPinned(messageId: string, actor: Actor, pinned: boolean) {
    const row = await findMessage(messageId);
    const access = await channelAccess(row.channelId, actor);
    if (!access.canRead || row.deletedAt) throw new NotFoundError(MESSAGE_NOT_FOUND);
    if (access.isDirect) throw new BadRequestError('Tin nhắn riêng không có tính năng ghim.');
    if (!can(access.role, 'message.pin')) throw new ForbiddenError('Chỉ trưởng nhóm hoặc điều hành viên mới ghim được tin.');
    if (!access.canWrite) throw new ForbiddenError('Kênh này chỉ đọc, không ghim tin được.');
    if (pinned === (row.pinnedAt !== null)) return (await viewsOf([row], actor.userId, access))[0];

    const updated = await prisma.$transaction(async (tx) => {
      if (pinned) {
        await tx.$queryRaw`SELECT id FROM channels WHERE id = ${row.channelId} FOR UPDATE`;
        const count = await tx.message.count({ where: { channelId: row.channelId, deletedAt: null, pinnedAt: { not: null } } });
        if (count >= MAX_PINNED_MESSAGES) {
          throw new ConflictError(`Mỗi kênh chỉ ghim tối đa ${MAX_PINNED_MESSAGES} tin. Bỏ ghim một tin trước.`);
        }
      }
      return tx.message.update({
        where: { id: messageId },
        data: { pinnedAt: pinned ? new Date() : null },
        include: messageInclude,
      });
    });
    await broadcast('MESSAGE_UPDATED', updated, access);
    return (await viewsOf([updated], actor.userId, access))[0];
  }

  /**
   * Chia sẻ một bài viết vào kênh mặc định của Space, hoặc vào cuộc trò chuyện riêng: tạo một tin có
   * `sharedPostId` (kèm lời nhắn nếu có), phát realtime như tin thường. Bài trong cộng đồng chỉ chia sẻ
   * được bằng liên kết (BR-F03-12): thẻ xem trước sẽ lộ nội dung cho người không phải thành viên.
   */
  static async sharePost(postId: string, actor: Actor, dto: SharePostDto) {
    const post = await findVisiblePost(postId, await loadViewer(actor));
    if (post.communityId) {
      throw new BadRequestError('Bài trong cộng đồng chỉ chia sẻ được bằng liên kết.').withCode('COMMUNITY_POST');
    }

    let channelId: string | undefined;
    if (dto.spaceId) {
      const channel = await prisma.channel.findFirst({
        where: { spaceId: dto.spaceId },
        orderBy: [{ isDefault: 'desc' }, { position: 'asc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      channelId = channel?.id;
    } else if (dto.userId) {
      channelId = (await DirectService.open(actor.userId, dto.userId)).channelId;
    } else {
      const direct = await prisma.directConversation.findUnique({ where: { id: dto.conversationId! }, select: { channelId: true } });
      channelId = direct?.channelId;
    }
    if (!channelId) throw new NotFoundError(dto.spaceId ? 'Không tìm thấy không gian nhóm.' : 'Không tìm thấy cuộc trò chuyện.');

    const { message } = await MessageService.send(channelId, actor, {
      clientId: randomUUID(),
      content: dto.note,
      replyToId: null,
      attachmentIds: [],
      mentionIds: [],
      sharedPostId: postId,
    });
    return message;
  }

  /** BR-F09-09 → 11. Trả `created = false` khi `clientId` đã có (gửi lại). */
  static async send(channelId: string, actor: Actor, dto: SendMessageDto & { sharedPostId?: string }) {
    const access = await readableChannel(channelId, actor);

    const existing = await prisma.message.findUnique({
      where: { authorId_clientId: { authorId: actor.userId, clientId: dto.clientId } },
      include: messageInclude,
    });
    if (existing) {
      if (existing.channelId !== channelId) {
        throw new BadRequestError('clientId đã dùng cho tin ở kênh khác.', { clientId: 'Đã được dùng.' });
      }
      return { created: false, message: (await viewsOf([existing], actor.userId, access))[0] };
    }

    if (!access.canWrite) throw new ForbiddenError('Bạn chỉ xem được kênh này, không gửi tin được.');

    if (dto.replyToId) {
      const target = await prisma.message.findUnique({ where: { id: dto.replyToId }, select: { channelId: true } });
      if (target?.channelId !== channelId) {
        throw new BadRequestError('Tin được trả lời không thuộc kênh này.', { replyToId: 'Chỉ trả lời tin trong cùng kênh.' });
      }
    }

    if (dto.attachmentIds.length) {
      const usable = await prisma.upload.count({
        where: { id: { in: dto.attachmentIds }, ownerId: actor.userId, postId: null, messageId: null },
      });
      if (usable !== dto.attachmentIds.length) {
        throw new BadRequestError('Tệp đính kèm không hợp lệ.', {
          attachmentIds: 'Tệp không tồn tại, không phải của bạn, hoặc đã dùng ở nơi khác. Hãy tải lên lại.',
        });
      }
    }

    checkRate(actor.userId);

    // Chỉ nhắc được thành viên đang hoạt động của nhóm (tin nhắn riêng không có nhắc tên).
    const memberRoles = !access.isDirect && dto.mentionIds.length ? await access.rolesOf(dto.mentionIds) : new Map();
    const mentionIds = dto.mentionIds.filter((id) => id !== actor.userId && memberRoles.has(id));

    let row: MessageRow;
    try {
      row = await prisma.$transaction(async (tx) => {
        const created = await tx.message.create({
          data: {
            channelId,
            authorId: actor.userId,
            clientId: dto.clientId,
            content: dto.content,
            replyToId: dto.replyToId,
            sharedPostId: dto.sharedPostId ?? null,
          },
        });
        await Promise.all(
          dto.attachmentIds.map((id, position) =>
            tx.upload.update({ where: { id }, data: { messageId: created.id, position } }),
          ),
        );
        if (mentionIds.length) {
          await tx.messageMention.createMany({ data: mentionIds.map((userId, position) => ({ messageId: created.id, userId, position })) });
        }
        return tx.message.findUniqueOrThrow({ where: { id: created.id }, include: messageInclude });
      });
    } catch (error) {
      // Hai request cùng clientId chạy song song: request sau trả về tin của request trước.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const again = await prisma.message.findUniqueOrThrow({
          where: { authorId_clientId: { authorId: actor.userId, clientId: dto.clientId } },
          include: messageInclude,
        });
        return { created: false, message: (await viewsOf([again], actor.userId, access))[0] };
      }
      throw error;
    }

    await broadcast('MESSAGE_CREATED', row, access);
    if (!access.isDirect) {
      notifyGroupMessage({
        channelId,
        messageId: row.id,
        authorId: actor.userId,
        authorName: row.author.fullName,
        content: row.content,
        hasAttachments: row.attachments.length > 0,
        isSharedPost: row.sharedPostId !== null,
        mentionIds,
      }).catch((error: unknown) => console.error('[notify] không báo được tin mới', error));
    }
    if (access.isDirect) {
      await DirectService.touch(channelId, row.createdAt).catch((error: unknown) =>
        console.error('[direct] không cập nhật được cuộc trò chuyện', error),
      );
    }
    return { created: true, message: (await viewsOf([row], actor.userId, access))[0] };
  }

  /** BR-F09-03: chỉ người gửi, khi kênh còn gửi được. */
  static async update(messageId: string, actor: Actor, content: string) {
    const row = await findMessage(messageId);
    const access = await channelAccess(row.channelId, actor);
    if (!access.canRead || row.deletedAt) throw new NotFoundError(MESSAGE_NOT_FOUND);
    if (row.authorId !== actor.userId) throw new ForbiddenError('Bạn chỉ sửa được tin của mình.');
    if (!access.canWrite) throw new ForbiddenError('Kênh này chỉ đọc, không sửa tin được.');
    if (!content && row.attachments.length === 0 && !row.sharedPostId) {
      throw new BadRequestError('Nội dung không được để trống.', { content: 'Hãy nhập nội dung.' });
    }
    const updated = await prisma.message.update({
      where: { id: messageId },
      data: { content, editedAt: new Date() },
      include: messageInclude,
    });
    await broadcast('MESSAGE_UPDATED', updated, access);
    return (await viewsOf([updated], actor.userId, access))[0];
  }

  /** BR-F09-04: người gửi, Owner hoặc Moderator; xóa mềm. */
  static async remove(messageId: string, actor: Actor) {
    const row = await findMessage(messageId);
    const access = await channelAccess(row.channelId, actor);
    if (!access.canRead || row.deletedAt) throw new NotFoundError(MESSAGE_NOT_FOUND);
    const isAuthor = row.authorId === actor.userId;
    if (!isAuthor && !can(access.role, 'message.deleteOthers')) {
      throw new ForbiddenError('Bạn không thể xóa tin của người khác.');
    }
    if (!access.canWrite) throw new ForbiddenError('Kênh này chỉ đọc, không xóa tin được.');
    // Đính kèm vẫn gắn với tin (không dùng lại được) nhưng bị ẩn khỏi API. Xóa thì bỏ ghim luôn.
    await prisma.message.update({ where: { id: messageId }, data: { deletedAt: new Date(), pinnedAt: null } });
    emitToChannel(row.channelId, 'MESSAGE_DELETED', { channelId: row.channelId, messageId });
  }
}
