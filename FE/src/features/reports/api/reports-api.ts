// POST /reports (F12, US-F12-01): sinh viên báo cáo bài viết, bình luận, người dùng hoặc nhóm.
import { request } from '../../../services/http-client';
import { reportReceiptSchema, type CreateReportInput, type ReportReceipt } from '../model/report-schemas';

export async function createReport(input: CreateReportInput): Promise<ReportReceipt> {
  const data = await request('/reports', { method: 'POST', body: JSON.stringify(input) });
  return reportReceiptSchema.parse(data);
}
