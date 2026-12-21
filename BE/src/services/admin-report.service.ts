import type { ReportTargetType } from '@prisma/client';
import { prisma } from '../db/client.js';
import { NEWEST_FIRST } from '../utils/cursor.js';
import { NotFoundError } from '../utils/errors.js';
import { skipTake, toPaged } from '../utils/pagination.js';
import type { ListReportsQuery } from '../validations/admin.validation.js';

const WITH_REPORTER = { reporter: { select: { id: true, fullName: true, email: true } } } as const;

async function findReport(id: string) {
  const report = await prisma.report.findUnique({ where: { id }, include: WITH_REPORTER });
  if (!report) throw new NotFoundError('Không tìm thấy báo cáo.');
  return report;
}

/** Thông tin hiện tại của đối tượng bị báo cáo, để Admin không phải mở thêm trang khác. */
async function targetOf(type: ReportTargetType, id: string) {
  if (type === 'USER') {
    return prisma.user.findUnique({
      where: { id },
      select: { id: true, fullName: true, email: true, role: true, status: true },
    });
  }
  if (type === 'SPACE') {
    return prisma.space.findUnique({
      where: { id },
      select: { id: true, name: true, status: true, owner: { select: { id: true, fullName: true } } },
    });
  }
  return null; // Bài viết và bình luận: chờ model Post/Comment.
}

export class AdminReportService {
  /** sameTargetCount = tổng số báo cáo về cùng đối tượng, giúp Admin chọn việc cần xử lý trước. */
  static async list(query: ListReportsQuery) {
    const where = { status: query.status, targetType: query.targetType };
    const [total, rows] = await Promise.all([
      prisma.report.count({ where }),
      prisma.report.findMany({ where, include: WITH_REPORTER, orderBy: NEWEST_FIRST, ...skipTake(query) }),
    ]);
    const counts = await prisma.report.groupBy({
      by: ['targetId'],
      where: { targetId: { in: rows.map((r) => r.targetId) } },
      _count: true,
    });
    const countOf = new Map(counts.map((c) => [c.targetId, c._count]));
    const items = rows.map((r) => ({ ...r, sameTargetCount: countOf.get(r.targetId) ?? 0 }));
    return toPaged(items, total, query);
  }

  static async getDetail(id: string) {
    const report = await findReport(id);
    return { ...report, target: await targetOf(report.targetType, report.targetId) };
  }
}
