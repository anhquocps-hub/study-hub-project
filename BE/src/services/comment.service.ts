import { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import {
  afterCursor,
  afterCursorAsc,
  decodeCursor,
  NEWEST_FIRST,
  OLDEST_FIRST,
  parseLimit,
  toPage,
} from '../utils/cursor.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { CreateCommentDto, ListCommentsQuery } from '../validations/post.validation.js';
import type { Actor } from './community.service.js';
import { excerptOf, notifyUser } from './notification.service.js';
import { findVisiblePost, loadViewer, userSummary } from './post.service.js';

const NOT_FOUND = 'Không tìm thấy bình luận.';
/** Mỗi bài ghim tối đa 3 bình luận gốc. */
export const MAX_PINNED = 3;

const commentInclude = {
  author: { select: { id: true, fullName: true, university: { select: { name: true } }, profile: { select: { avatarUrl: true } } } },
  _count: { select: { replies: { where: { deletedAt: null } } } },
} satisfies Prisma.CommentInclude;

type CommentRow = Prisma.CommentGetPayload<{ include: typeof commentInclude }>;

/** Đúng schema `Comment` trong openapi.yaml. Bình luận đã xóa không lộ nội dung. */
function toView(row: CommentRow) {
  const isDeleted = row.deletedAt !== null;
  return {
    id: row.id,
    postId: row.postId,
    parentId: row.parentId,
    author: userSummary(row.author),
    content: isDeleted ? '' : row.content,
    isDeleted,
    isEdited: row.editedAt !== null,
    pinnedAt: row.pinnedAt?.toISOString() ?? null,
    replyCount: row.parentId === null ? row._count.replies : 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** Bình luận còn hiện được, của một bài người xem được thấy. */
async function findOwnComment(commentId: string, actor: Actor) {
  const comment = await prisma.comment.findUnique({ where: { id: commentId } });
  if (!comment || comment.deletedAt) throw new NotFoundError(NOT_FOUND);
  await findVisiblePost(comment.postId, await loadViewer(actor));
  return comment;
}

/** Người được trả lời có thể đã rời cộng đồng của bài: khi đó không được gửi trích đoạn cho họ nữa. */
async function canReadPost(userId: string, communityId: string | null) {
  if (!communityId) return true;
  const member = await prisma.communityMember.findUnique({
    where: { communityId_userId: { communityId, userId } },
    select: { status: true },
  });
  return member?.status === 'ACTIVE';
}

export class CommentService {
  /**
   * Bình luận gốc: mới nhất trước, để bình luận vừa gửi hiện trên cùng như FE đang làm.
   * Phản hồi: cũ nhất trước (BR-F04-12). Bình luận gốc đã xóa chỉ còn hiện khi còn phản hồi (BR-F04-13).
   * Bình luận đã ghim không nằm trong danh sách phân trang: trang đầu của bình luận gốc trả riêng
   * `pinned` (ghim trước đứng trước).
   */
  static async list(postId: string, actor: Actor, query: ListCommentsQuery) {
    await findVisiblePost(postId, await loadViewer(actor));
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor(query.cursor);
    const isReplies = Boolean(query.parentId);
    const where: Prisma.CommentWhereInput = isReplies
      ? { postId, parentId: query.parentId, deletedAt: null, ...afterCursorAsc(cursor) }
      : {
          postId,
          parentId: null,
          pinnedAt: null,
          AND: [
            { OR: [{ deletedAt: null }, { replies: { some: { deletedAt: null } } }] },
            afterCursor(cursor),
          ],
        };
    const rows = await prisma.comment.findMany({
      where,
      include: commentInclude,
      orderBy: isReplies ? OLDEST_FIRST : NEWEST_FIRST,
      take: limit + 1,
    });
    const page = toPage(rows, limit);
    const result = { items: page.items.map(toView), nextCursor: page.nextCursor };
    if (isReplies || cursor) return result;
    const pinned = await prisma.comment.findMany({
      where: { postId, parentId: null, deletedAt: null, pinnedAt: { not: null } },
      include: commentInclude,
      orderBy: [{ pinnedAt: 'asc' }, { id: 'asc' }],
    });
    return { ...result, pinned: pinned.map(toView) };
  }

  /**
   * Một bình luận, để mở từ thông báo (BR-F11b-06). Giống danh sách: bình luận gốc đã xóa chỉ còn hiện
   * (dạng giữ chỗ) khi còn phản hồi.
   */
  static async get(commentId: string, actor: Actor) {
    const row = await prisma.comment.findUnique({ where: { id: commentId }, include: commentInclude });
    if (!row || (row.deletedAt && row._count.replies === 0)) throw new NotFoundError(NOT_FOUND);
    await findVisiblePost(row.postId, await loadViewer(actor));
    return toView(row);
  }

  /**
   * Tác giả bài ghim / bỏ ghim một bình luận gốc còn hiện. Tối đa MAX_PINNED mỗi bài:
   * khóa dòng bài viết trong giao dịch để hai lần ghim cùng lúc không vượt giới hạn.
   */
  static async setPinned(commentId: string, actor: Actor, pinned: boolean) {
    const comment = await findOwnComment(commentId, actor);
    const post = await prisma.post.findUniqueOrThrow({ where: { id: comment.postId }, select: { authorId: true } });
    if (post.authorId !== actor.userId) throw new ForbiddenError('Chỉ tác giả bài viết mới ghim được bình luận.');
    if (comment.parentId !== null) throw new BadRequestError('Chỉ ghim được bình luận gốc, không ghim phản hồi.');
    if (pinned === (comment.pinnedAt !== null)) {
      return toView(await prisma.comment.findUniqueOrThrow({ where: { id: commentId }, include: commentInclude }));
    }
    const row = await prisma.$transaction(async (tx) => {
      if (pinned) {
        await tx.$queryRaw`SELECT id FROM posts WHERE id = ${comment.postId} FOR UPDATE`;
        const count = await tx.comment.count({
          where: { postId: comment.postId, parentId: null, deletedAt: null, pinnedAt: { not: null } },
        });
        if (count >= MAX_PINNED) {
          throw new ConflictError(`Mỗi bài chỉ ghim tối đa ${MAX_PINNED} bình luận. Bỏ ghim một bình luận trước.`);
        }
      }
      return tx.comment.update({
        where: { id: commentId },
        data: { pinnedAt: pinned ? new Date() : null },
        include: commentInclude,
      });
    });
    return toView(row);
  }

  /** Trả lời một phản hồi thì phản hồi mới gắn vào bình luận gốc (BR-F04-12). */
  static async create(postId: string, actor: Actor, dto: CreateCommentDto) {
    const post = await findVisiblePost(postId, await loadViewer(actor));
    let parentId: string | null = null;
    let repliedToId: string | null = null;
    if (dto.parentId) {
      const parent = await prisma.comment.findUnique({ where: { id: dto.parentId } });
      if (!parent || parent.postId !== postId) {
        throw new BadRequestError('Bình luận được trả lời không thuộc bài này.', { parentId: 'Bình luận không tồn tại.' });
      }
      parentId = parent.parentId ?? parent.id;
      if (parent.authorId === post.authorId || (await canReadPost(parent.authorId, post.communityId))) repliedToId = parent.authorId;
    }
    const row = await prisma.comment.create({
      data: { postId, authorId: actor.userId, parentId, content: dto.content },
      include: commentInclude,
    });
    // BR-F04-15, BR-F11b-07: báo sau khi đã lưu, để không báo về bình luận lưu hỏng.
    const data = { postId, commentId: row.id, excerpt: excerptOf(row.content) };
    if (repliedToId) notifyUser(repliedToId, 'REPLY_CREATED', actor.userId, data);
    // BR-F11b-02: chủ bài cũng là người được trả lời thì chỉ nhận REPLY_CREATED.
    if (repliedToId !== post.authorId) notifyUser(post.authorId, 'COMMENT_CREATED', actor.userId, data);
    return toView(row);
  }

  static async update(commentId: string, actor: Actor, content: string) {
    const comment = await findOwnComment(commentId, actor);
    if (comment.authorId !== actor.userId) throw new ForbiddenError('Chỉ tác giả mới sửa được bình luận.');
    const row = await prisma.comment.update({
      where: { id: commentId },
      data: { content, editedAt: new Date() },
      include: commentInclude,
    });
    return toView(row);
  }

  static async remove(commentId: string, actor: Actor) {
    const comment = await findOwnComment(commentId, actor);
    if (comment.authorId !== actor.userId && actor.role !== 'ADMIN') {
      throw new ForbiddenError('Chỉ tác giả hoặc quản trị viên mới xóa được bình luận.');
    }
    // Xóa thì bỏ ghim luôn: chỗ ghim được trả lại cho bình luận khác
    await prisma.comment.update({ where: { id: commentId }, data: { deletedAt: new Date(), pinnedAt: null } });
  }
}
