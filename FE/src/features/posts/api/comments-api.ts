import { z } from 'zod';
import { request } from '../../../services/http-client';
import { appendPageQuery, pageSchema, type Page, type PageQuery } from '../../../shared/lib/pagination';
import { commentSchema, type Comment, type CommentInput } from '../model/comment-schemas';

export interface CommentQuery extends PageQuery {
  /** Bỏ trống = bình luận gốc (mới nhất trước); có id = phản hồi của bình luận đó (cũ nhất trước). */
  parentId?: string;
}

/** Trang bình luận. Trang đầu của bình luận gốc có thêm `pinned` (không lặp lại trong `items`). */
export interface CommentPage extends Page<Comment> {
  pinned?: Comment[];
}

const commentPageSchema = pageSchema(commentSchema).extend({ pinned: z.array(commentSchema).optional() });

/** GET /posts/:postId/comments?parentId=&cursor=&limit= → { items, nextCursor, pinned? }. */
export async function listComments(postId: string, query: CommentQuery = {}, signal?: AbortSignal): Promise<CommentPage> {
  const params = new URLSearchParams();
  if (query.parentId) params.set('parentId', query.parentId);
  appendPageQuery(params, query);
  const search = params.size ? `?${params}` : '';
  return commentPageSchema.parse(await request(`/posts/${encodeURIComponent(postId)}/comments${search}`, { signal }));
}

/** Một bình luận, để mở từ thông báo. Đã bị xóa → 404 (bình luận gốc còn phản hồi thì isDeleted = true). */
export async function getComment(commentId: string, signal?: AbortSignal): Promise<Comment> {
  return commentSchema.parse(await request(`/comments/${encodeURIComponent(commentId)}`, { signal }));
}

export async function createComment(postId: string, input: CommentInput): Promise<Comment> {
  const data = await request(`/posts/${encodeURIComponent(postId)}/comments`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return commentSchema.parse(data);
}

export async function updateComment(commentId: string, input: { content: string }): Promise<Comment> {
  const data = await request(`/comments/${encodeURIComponent(commentId)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return commentSchema.parse(data);
}

/** Tác giả bài ghim (PUT) / bỏ ghim (DELETE) một bình luận gốc. Quá 3 ghim → 409. */
export async function setCommentPinned(commentId: string, pinned: boolean): Promise<Comment> {
  const data = await request(`/comments/${encodeURIComponent(commentId)}/pin`, { method: pinned ? 'PUT' : 'DELETE' });
  return commentSchema.parse(data);
}

/** Xóa bình luận gốc thì BE xóa luôn các phản hồi của nó. */
export async function deleteComment(commentId: string): Promise<void> {
  await request(`/comments/${encodeURIComponent(commentId)}`, { method: 'DELETE' });
}
