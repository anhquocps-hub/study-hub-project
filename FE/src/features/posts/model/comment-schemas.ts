import { z } from 'zod';

export const COMMENT_MAX_LENGTH = 2000;
/** Mỗi bài ghim tối đa 3 bình luận gốc (giống BE). */
export const MAX_PINNED_COMMENTS = 3;

/**
 * Bình luận của bài viết. Chỉ có 1 cấp trả lời:
 * - parentId = null: bình luận gốc, replyCount là số phản hồi của nó.
 * - parentId = id bình luận gốc: phản hồi (replyCount luôn 0).
 */
export const commentSchema = z.object({
  id: z.string(),
  postId: z.string(),
  parentId: z.string().nullable(),
  author: z.object({
    id: z.string(),
    fullName: z.string(),
    avatarUrl: z.string().nullable(),
    universityName: z.string().nullable().optional(),
  }),
  /** Rỗng khi isDeleted: FE hiện "Bình luận đã bị xóa". */
  content: z.string(),
  /** Bình luận gốc đã xóa nhưng còn phản hồi thì vẫn giữ chỗ (BR-F04-13). */
  isDeleted: z.boolean().default(false),
  isEdited: z.boolean().default(false),
  /** Thời điểm tác giả bài ghim bình luận; null = không ghim. */
  pinnedAt: z.string().nullable().default(null),
  replyCount: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Comment = z.infer<typeof commentSchema>;

export const commentFormSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập nội dung bình luận.')
    .max(COMMENT_MAX_LENGTH, `Bình luận tối đa ${COMMENT_MAX_LENGTH} ký tự.`),
});
export type CommentFormInput = z.input<typeof commentFormSchema>;

export interface CommentInput {
  content: string;
  /** null = bình luận gốc; id bình luận gốc = trả lời bình luận đó. */
  parentId: string | null;
}
