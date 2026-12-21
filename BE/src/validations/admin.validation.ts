import { z } from 'zod';

const pageFields = {
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const keywordField = z.string().trim().max(100).default('');

export const listReportsQuery = z.object({
  ...pageFields,
  status: z.enum(['PENDING', 'REVIEWED', 'RESOLVED', 'REJECTED']).optional(),
  targetType: z.enum(['USER', 'POST', 'COMMENT', 'SPACE']).optional(),
});

/** REMOVE_CONTENT (gỡ bài viết, bình luận): thêm khi có model Post/Comment. */
export const handleReportSchema = z
  .object({
    status: z.enum(['REVIEWED', 'RESOLVED', 'REJECTED']),
    action: z.enum(['NONE', 'BAN_USER', 'CLOSE_SPACE']).default('NONE'),
    note: z.string().trim().max(1000, 'Ghi chú tối đa 1000 ký tự.').optional(),
  })
  .refine((v) => v.action === 'NONE' || v.status === 'RESOLVED', {
    path: ['action'],
    message: 'Chỉ áp dụng hình thức xử lý khi đánh dấu RESOLVED.',
  });

export const adminCommunitiesQuery = z.object({
  ...pageFields,
  q: keywordField,
  status: z.enum(['ACTIVE', 'PENDING_APPROVAL', 'REJECTED', 'ARCHIVED']).optional(),
  type: z.enum(['UNIVERSITY', 'SUBJECT', 'INTEREST']).optional(),
});

export const reviewCommunitySchema = z.object({ decision: z.enum(['APPROVE', 'REJECT']) });

export const adminSpacesQuery = z.object({
  ...pageFields,
  q: keywordField,
  status: z.enum(['ACTIVE', 'CLOSED']).optional(),
});

export type ListReportsQuery = z.output<typeof listReportsQuery>;
export type HandleReportDto = z.output<typeof handleReportSchema>;
export type AdminCommunitiesQuery = z.output<typeof adminCommunitiesQuery>;
export type ReviewCommunityDto = z.output<typeof reviewCommunitySchema>;
export type AdminSpacesQuery = z.output<typeof adminSpacesQuery>;
