import type { ReportTargetType } from '@prisma/client';
import { prisma } from '../db/client.js';
import { afterCursor, decodeCursor, NEWEST_FIRST, parseLimit, toPage } from '../utils/cursor.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import type { CreateReportDto, ListMyReportsQuery } from '../validations/report.validation.js';

// Người báo cáo chỉ thấy trạng thái, không thấy ghi chú nội bộ của admin.
const REPORT_SELECT = {
  id: true,
  targetType: true,
  targetId: true,
  reason: true,
  description: true,
  status: true,
  createdAt: true,
} as const;

/** Trả về id của người sở hữu đối tượng bị báo cáo; ném 404 nếu không có. */
async function ownerOf(type: ReportTargetType, id: string): Promise<string> {
  if (type === 'USER') {
    const user = await prisma.user.findUnique({ where: { id }, select: { id: true } });
    if (!user) throw new NotFoundError('Không tìm thấy người dùng.');
    return user.id;
  }
  if (type === 'SPACE') {
    const space = await prisma.space.findUnique({ where: { id }, select: { ownerId: true } });
    if (!space) throw new NotFoundError('Không tìm thấy nhóm.');
    return space.ownerId;
  }
  // Bài viết và bình luận: chờ model Post/Comment lên dev.
  throw new BadRequestError('Chưa hỗ trợ báo cáo loại này.');
}

export class ReportService {
  static async create(reporterId: string, dto: CreateReportDto) {
    const ownerId = await ownerOf(dto.targetType, dto.targetId);
    if (ownerId === reporterId) throw new BadRequestError('Bạn không thể báo cáo chính mình hoặc nhóm của mình.');

    return prisma.$transaction(async (tx) => {
      // Khóa dòng của người báo cáo: hai request giống nhau gửi cùng lúc phải chạy lần lượt, không tạo 2 report.
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${reporterId} FOR UPDATE`;
      const open = await tx.report.findFirst({
        where: {
          reporterId,
          targetType: dto.targetType,
          targetId: dto.targetId,
          status: { in: ['PENDING', 'REVIEWED'] },
        },
        select: { id: true },
      });
      if (open) throw new ConflictError('Bạn đã báo cáo nội dung này, admin đang xem xét.');

      return tx.report.create({ data: { ...dto, reporterId }, select: REPORT_SELECT });
    });
  }

  static async listMine(reporterId: string, query: ListMyReportsQuery) {
    const limit = parseLimit(query.limit);
    const rows = await prisma.report.findMany({
      where: { reporterId, ...afterCursor(decodeCursor(query.cursor)) },
      select: REPORT_SELECT,
      orderBy: NEWEST_FIRST,
      take: limit + 1,
    });
    return toPage(rows, limit);
  }
}
