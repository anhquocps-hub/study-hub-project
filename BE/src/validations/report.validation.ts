import { z } from 'zod';

export const createReportSchema = z
  .object({
    targetType: z.enum(['USER', 'POST', 'COMMENT', 'SPACE']),
    targetId: z.string().trim().min(1, 'Thiếu đối tượng cần báo cáo.'),
    reason: z.enum(['SPAM', 'HARASSMENT', 'INAPPROPRIATE', 'SCAM', 'OTHER']),
    description: z.string().trim().max(1000, 'Mô tả tối đa 1000 ký tự.').default(''),
  })
  .refine((v) => v.reason !== 'OTHER' || v.description.length >= 10, {
    path: ['description'],
    message: 'Vui lòng mô tả rõ lý do (ít nhất 10 ký tự).',
  });

export const listMyReportsQuery = z.object({
  limit: z.string().optional(),
  cursor: z.string().optional(),
});

export type CreateReportDto = z.output<typeof createReportSchema>;
export type ListMyReportsQuery = z.output<typeof listMyReportsQuery>;
