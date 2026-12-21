import { z } from 'zod';
import { projectInputSchema, seekingInputSchema, studyGroupInputSchema } from './recruitment.validation.js';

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

/** Người được gắn thẻ (@tên), theo thứ tự xuất hiện. */
const mentionIdsField = z
  .array(z.uuid('Người được gắn thẻ không hợp lệ.'))
  .max(20, 'Tối đa gắn thẻ 20 người.')
  .transform((ids) => [...new Set(ids)]);

/** Phần riêng theo loại bài (F05): đúng loại thì bắt buộc, loại khác thì bỏ qua. */
const DETAIL_FOR = { FIND_TEAMMATE: 'project', FIND_STUDY_GROUP: 'studyGroup', FIND_PROJECT: 'seeking' } as const;

export const createPostSchema = z
  .object({
    type: z.enum(['GENERAL', 'QUESTION', 'FIND_TEAMMATE', 'FIND_PROJECT', 'FIND_STUDY_GROUP']),
    title: titleField.optional().transform((v) => v ?? null),
    content: contentField,
    tags: tagsField.default([]),
    attachmentIds: attachmentIdsField.default([]),
    mentionIds: mentionIdsField.default([]),
    communityId: z.uuid('Cộng đồng không hợp lệ.').nullable().optional().transform((v) => v ?? null),
    project: projectInputSchema.optional(),
    studyGroup: studyGroupInputSchema.optional(),
    seeking: seekingInputSchema.optional(),
  })
  .superRefine((v, ctx) => {
    const field = DETAIL_FOR[v.type as keyof typeof DETAIL_FOR];
    if (field && !v[field]) ctx.addIssue({ code: 'custom', path: [field], message: 'Thiếu thông tin cho loại bài này.' });
  })
  .transform(({ project, studyGroup, seeking, ...base }) => ({
    ...base,
    project: base.type === 'FIND_TEAMMATE' ? (project ?? null) : null,
    studyGroup: base.type === 'FIND_STUDY_GROUP' ? (studyGroup ?? null) : null,
    seeking: base.type === 'FIND_PROJECT' ? (seeking ?? null) : null,
  }));

/** `type` và `communityId` bị bỏ qua (BR-F04-07): zod mặc định loại bỏ trường lạ. */
export const updatePostSchema = z
  .object({
    title: titleField.optional(),
    content: contentField.optional(),
    tags: tagsField.optional(),
    attachmentIds: attachmentIdsField.optional(),
    mentionIds: mentionIdsField.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'Cần gửi ít nhất một trường để sửa.');

export const listPostsQuery = z.object({
  communityId: z.uuid().optional(),
  authorId: z.uuid().optional(),
  /** Bài nhóm học của môn này (F05). */
  subjectId: z.string().trim().min(1).optional(),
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
