/** Mock POST /reports: theo đúng BR-F12-02/03/04 và đưa báo cáo vào kho chung để khu quản trị thấy ngay. */
import { ApiError } from '../../../services/http-client';
import { mockDb } from '../../../test/mock-db';
import { actionsFor, mockModeration } from '../../../test/mock-moderation';
import type { CreateReportInput, ReportReceipt } from '../model/report-schemas';

export async function createReport(input: CreateReportInput): Promise<ReportReceipt> {
  await mockDb.delay(300);
  const me = mockDb.session.getUserId();
  if (!me) throw new ApiError(401, 'Vui lòng đăng nhập.');
  if (input.targetType === 'USER' && input.targetId === me) {
    throw new ApiError(400, 'Bạn không thể báo cáo chính mình hoặc nội dung của mình.');
  }
  const description = input.description.trim();
  if (input.reason === 'OTHER' && !description) {
    throw new ApiError(400, 'Vui lòng mô tả vấn đề.', { description: 'Lý do "Khác" cần có mô tả.' });
  }
  const duplicate = mockModeration.reports.some(
    (r) => r.reporter.id === me && r.targetType === input.targetType && r.targetId === input.targetId && mockModeration.isOpen(r),
  );
  if (duplicate) throw new ApiError(409, 'Bạn đã báo cáo nội dung này, admin đang xem xét.');

  const profile = mockDb.getProfile(me);
  const createdAt = new Date().toISOString();
  const id = `r-${Date.now()}-${mockModeration.reports.length}`;
  mockModeration.reports.unshift({
    id,
    targetType: input.targetType,
    targetId: input.targetId,
    reason: input.reason,
    description,
    status: 'PENDING',
    action: null,
    resolutionNote: null,
    reporter: { id: me, fullName: profile?.fullName ?? 'Người dùng', avatarUrl: null, universityName: null },
    handledBy: null,
    handledAt: null,
    createdAt,
    target: { exists: true, removed: false, label: `${input.targetType} ${input.targetId}`, excerpt: '', author: null, link: null },
    openReportsOnTarget: 0,
    allowedActions: actionsFor(input.targetType),
  });
  return { id, status: 'PENDING', createdAt };
}
