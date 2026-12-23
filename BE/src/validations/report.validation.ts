import { z } from 'zod';

const TARGET_TYPES = ['USER', 'POST', 'COMMENT', 'SPACE'] as const;
const noteField = z.string().trim().max(500, 'Ghi chú tối đa 500 ký tự.');

/** BR-F12-04. Kiểm tra "OTHER cần mô tả" nằm ở policy để trả đúng lỗi cho từng trường. */
export const createReportSchema = z.object({
  targetType: z.enum(TARGET_TYPES, 'Loại đối tượng không hợp lệ.'),
  targetId: z.uuid('Mã đối tượng không hợp lệ.'),
  reason: z.enum(['SPAM', 'HARASSMENT', 'INAPPROPRIATE', 'SCAM', 'OTHER'], 'Vui lòng chọn lý do báo cáo.'),
  description: z.string().trim().max(500, 'Mô tả tối đa 500 ký tự.').default(''),
});
export type CreateReportDto = z.infer<typeof createReportSchema>;

export const resolveReportSchema = z.object({
  action: z.enum(['NONE', 'REMOVE_CONTENT', 'BAN_USER', 'CLOSE_SPACE'], 'Vui lòng chọn hành động xử lý.'),
  note: noteField.default(''),
});
export type ResolveReportDto = z.infer<typeof resolveReportSchema>;

export const reportNoteSchema = z.object({ note: noteField.default('') });

const page = { cursor: z.string().optional(), limit: z.string().optional() };

export const listAdminReportsQuery = z.object({
  status: z.enum(['OPEN', 'PENDING', 'REVIEWED', 'RESOLVED', 'REJECTED']).optional(),
  targetType: z.enum(TARGET_TYPES).optional(),
  ...page,
});
export type ListAdminReportsQuery = z.infer<typeof listAdminReportsQuery>;

export const listAdminPostsQuery = z.object({
  q: z.string().trim().max(100).default(''),
  type: z.enum(['GENERAL', 'QUESTION', 'FIND_TEAMMATE', 'FIND_PROJECT', 'FIND_STUDY_GROUP']).optional(),
  status: z.enum(['VISIBLE', 'REMOVED']).optional(),
  reported: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  ...page,
});
export type ListAdminPostsQuery = z.infer<typeof listAdminPostsQuery>;

export const listAdminCommunitiesQuery = z.object({
  q: z.string().trim().max(100).default(''),
  type: z.enum(['UNIVERSITY', 'SUBJECT', 'INTEREST']).optional(),
  status: z.enum(['ACTIVE', 'PENDING_APPROVAL', 'REJECTED', 'ARCHIVED']).optional(),
  ...page,
});
export type ListAdminCommunitiesQuery = z.infer<typeof listAdminCommunitiesQuery>;

export const communityAdminActionParam = z.enum(['approve', 'reject', 'archive', 'restore'], 'Thao tác không hợp lệ.');
