import { z } from 'zod';

export const listNotificationsQuery = z.object({
  cursor: z.string().optional(),
  limit: z.string().optional(),
  /** true = chỉ thông báo chưa đọc. */
  unread: z
    .enum(['true', 'false'], 'unread phải là true hoặc false.')
    .transform((value) => value === 'true')
    .optional(),
});

/** Không gửi `ids` = đánh dấu tất cả đã đọc. */
export const markReadSchema = z.object({
  ids: z.array(z.uuid('id thông báo không hợp lệ.')).min(1).max(100).optional(),
});
