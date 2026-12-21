import type { ReportTargetType } from '@prisma/client';
import { prisma } from '../db/client.js';
import { afterCursor, decodeCursor, NEWEST_FIRST, parseLimit, toPage } from '../utils/cursor.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import type { CreateReportDto, ListMyReportsQuery } from '../validations/report.validation.js';
import type { Actor } from './community.service.js';
import { loadViewer, visibleWhere } from './post.service.js';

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
async function ownerOf(type: ReportTargetType, id: string, reporter: Actor): Promise<string> {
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
  // Chỉ báo cáo được bài viết, bình luận mình đang xem được. Còn lại là 404, để không lộ rằng nó có tồn tại.
  const visible = visibleWhere(await loadViewer(reporter));
  if (type === 'POST') {
    const post = await prisma.post.findFirst({ where: { id, ...visible }, select: { authorId: true } });
    if (!post) throw new NotFoundError('Không tìm thấy bài viết.');
    return post.authorId;
  }
  const comment = await prisma.comment.findFirst({
    where: { id, deletedAt: null, post: visible },
    select: { authorId: true },
  });
  if (!comment) throw new NotFoundError('Không tìm thấy bình luận.');
  return comment.authorId;
}

export class ReportService {
  static async create(reporter: Actor, dto: CreateReportDto) {
    const reporterId = reporter.userId;
    const ownerId = await ownerOf(dto.targetType, dto.targetId, reporter);
    if (ownerId === reporterId) {
      throw new BadRequestError('Bạn không thể báo cáo chính mình, nội dung hoặc nhóm của mình.');
    }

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
