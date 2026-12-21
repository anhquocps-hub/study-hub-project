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
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { CreateCommentDto, ListCommentsQuery } from '../validations/post.validation.js';
import type { Actor } from './community.service.js';
import { findVisiblePost, loadViewer, userSummary } from './post.service.js';

const NOT_FOUND = 'Không tìm thấy bình luận.';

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

export class CommentService {
  /**
   * Bình luận gốc: mới nhất trước, để bình luận vừa gửi hiện trên cùng như FE đang làm.
   * Phản hồi: cũ nhất trước (BR-F04-12). Bình luận gốc đã xóa chỉ còn hiện khi còn phản hồi (BR-F04-13).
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
    return { items: page.items.map(toView), nextCursor: page.nextCursor };
  }

  /** Trả lời một phản hồi thì phản hồi mới gắn vào bình luận gốc (BR-F04-12). */
  static async create(postId: string, actor: Actor, dto: CreateCommentDto) {
    await findVisiblePost(postId, await loadViewer(actor));
    let parentId: string | null = null;
    if (dto.parentId) {
      const parent = await prisma.comment.findUnique({ where: { id: dto.parentId } });
      if (!parent || parent.postId !== postId) {
        throw new BadRequestError('Bình luận được trả lời không thuộc bài này.', { parentId: 'Bình luận không tồn tại.' });
      }
      parentId = parent.parentId ?? parent.id;
    }
    const row = await prisma.comment.create({
      data: { postId, authorId: actor.userId, parentId, content: dto.content },
      include: commentInclude,
    });
    // BR-F04-15: phát sự kiện COMMENT_CREATED / REPLY_CREATED cho F11 khi có tính năng thông báo.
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
    await prisma.comment.update({ where: { id: commentId }, data: { deletedAt: new Date() } });
  }
}
