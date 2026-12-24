import { z } from 'zod';
import {
  REASON_LABELS,
  REPORT_REASONS,
  type ReportReason,
  type ReportTargetType,
} from '../../admin/model/admin-schemas';

export { REASON_LABELS, REPORT_REASONS, type ReportReason, type ReportTargetType };

/** BR-F12-04: mô tả tối đa 500 ký tự, bắt buộc khi lý do là "Khác". */
export const REPORT_DESCRIPTION_MAX = 500;

export const reportReceiptSchema = z.object({
  id: z.string(),
  status: z.enum(['PENDING', 'REVIEWED', 'RESOLVED', 'REJECTED']),
  createdAt: z.string(),
});
export type ReportReceipt = z.infer<typeof reportReceiptSchema>;

export interface CreateReportInput {
  targetType: ReportTargetType;
  targetId: string;
  reason: ReportReason;
  description: string;
}

/** Tên đối tượng hiển thị trong tiêu đề hộp thoại. */
export const TARGET_NOUNS: Record<ReportTargetType, string> = {
  POST: 'bài viết',
  COMMENT: 'bình luận',
  USER: 'người dùng',
  SPACE: 'nhóm',
};
