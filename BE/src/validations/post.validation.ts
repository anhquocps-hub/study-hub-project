import { z } from 'zod';

/** Giống `normalizeTag` của FE: bỏ # ở đầu; chỉ chữ, số và . _ + - (BR-F04-03). */
const TAG_PATTERN = /^[\p{L}\p{N}._+-]{1,30}$/u;

const tagsField = z
  .array(z.string())
  .max(8, 'Tối đa 8 tag.')
  .transform((raw, ctx) => {
    const seen = new Set<string>();
    const tags: string[] = [];
    for (const item of raw) {
      const tag = item.trim().replace(/^#+/, '');
      if (!TAG_PATTERN.test(tag)) {
        ctx.addIssue({ code: 'custom', message: `Tag "${item}" không hợp lệ: 1–30 ký tự, chỉ gồm chữ, số và . _ + -` });
        return z.NEVER;
      }
      const key = tag.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        tags.push(tag);
      }
    }
    return tags;
  });

const titleField = z
  .string()
  .trim()
  .max(150, 'Tiêu đề tối đa 150 ký tự.')
  .nullable()
  .transform((v) => (v ? v : null));

const contentField = z
  .string()
  .trim()
  .min(10, 'Nội dung cần ít nhất 10 ký tự.')
  .max(5000, 'Nội dung tối đa 5000 ký tự.');

const attachmentIdsField = z
  .array(z.uuid('Đính kèm không hợp lệ.'))
  .max(7, 'Tối đa 4 ảnh và 3 file.')
  .transform((ids) => [...new Set(ids)]);

/** F04 chỉ nhận bài thường và câu hỏi; bài tuyển (FIND_*) do F05 thêm. */
export const SUPPORTED_POST_TYPES = ['GENERAL', 'QUESTION'] as const;

export const createPostSchema = z.object({
  type: z.enum(['GENERAL', 'QUESTION', 'FIND_TEAMMATE', 'FIND_PROJECT', 'FIND_STUDY_GROUP']).refine(
    (t) => (SUPPORTED_POST_TYPES as readonly string[]).includes(t),
    'Loại bài tuyển thành viên sẽ có ở bản cập nhật sau. Hãy chọn "Bài viết thường" hoặc "Đặt câu hỏi".',
  ),
  title: titleField.optional().transform((v) => v ?? null),
  content: contentField,
  tags: tagsField.default([]),
  attachmentIds: attachmentIdsField.default([]),
  communityId: z.uuid('Cộng đồng không hợp lệ.').nullable().optional().transform((v) => v ?? null),
});

/** `type` và `communityId` bị bỏ qua (BR-F04-07): zod mặc định loại bỏ trường lạ. */
export const updatePostSchema = z
  .object({
    title: titleField.optional(),
    content: contentField.optional(),
    tags: tagsField.optional(),
    attachmentIds: attachmentIdsField.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'Cần gửi ít nhất một trường để sửa.');

export const listPostsQuery = z.object({
  communityId: z.uuid().optional(),
  authorId: z.uuid().optional(),
  /** Lọc nhanh theo tên / mã môn: tìm trong tag, tiêu đề, nội dung. */
  subject: z.string().trim().max(100).optional(),
  cursor: z.string().optional(),
  limit: z.string().optional(),
});

const commentContent = z
  .string()
  .trim()
  .min(1, 'Vui lòng nhập nội dung bình luận.')
  .max(2000, 'Bình luận tối đa 2000 ký tự.');

export const createCommentSchema = z.object({
  content: commentContent,
  parentId: z.uuid('Bình luận gốc không hợp lệ.').nullable().optional().transform((v) => v ?? null),
});

export const updateCommentSchema = z.object({ content: commentContent });

export const listCommentsQuery = z.object({
  parentId: z.uuid().optional(),
  cursor: z.string().optional(),
  limit: z.string().optional(),
});

export type CreatePostDto = z.output<typeof createPostSchema>;
export type UpdatePostDto = z.output<typeof updatePostSchema>;
export type ListPostsQuery = z.output<typeof listPostsQuery>;
export type CreateCommentDto = z.output<typeof createCommentSchema>;
export type ListCommentsQuery = z.output<typeof listCommentsQuery>;
