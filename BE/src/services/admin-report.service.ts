import type { Prisma, ReportTargetType } from '@prisma/client';
import { prisma } from '../db/client.js';
import { allowedActions, canTransition } from '../policies/report.policy.js';
import { NEWEST_FIRST } from '../utils/cursor.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { skipTake, toPaged } from '../utils/pagination.js';
import type { HandleReportDto, ListReportsQuery } from '../validations/admin.validation.js';
import { toAttachment } from './post.service.js';
import { closeSpace } from './space.service.js';

const WITH_REPORTER = { reporter: { select: { id: true, fullName: true, email: true } } } as const;

async function findReport(id: string) {
  const report = await prisma.report.findUnique({ where: { id }, include: WITH_REPORTER });
  if (!report) throw new NotFoundError('Không tìm thấy báo cáo.');
  return report;
}

const PERSON = { select: { id: true, fullName: true, email: true, role: true, status: true } } as const;

/** Thông tin hiện tại của đối tượng bị báo cáo, để Admin không phải mở thêm trang khác. */
async function targetOf(type: ReportTargetType, id: string) {
  const where = { id };
  switch (type) {
    case 'USER':
      return prisma.user.findUnique({ where, ...PERSON });
    case 'SPACE':
      return prisma.space.findUnique({
        where,
        select: { id: true, name: true, status: true, owner: { select: { id: true, fullName: true } } },
      });
    case 'POST': {
      // Bài đã gỡ vẫn trả nội dung: Admin cần xem lại bằng chứng.
      const post = await prisma.post.findUnique({
        where,
        select: {
          id: true,
          type: true,
          title: true,
          content: true,
          createdAt: true,
          deletedAt: true,
          author: PERSON,
          attachments: { orderBy: { position: 'asc' } },
        },
      });
      return post && { ...post, attachments: post.attachments.map(toAttachment) };
    }
    case 'COMMENT':
      return prisma.comment.findUnique({
        where,
        select: { id: true, postId: true, content: true, createdAt: true, deletedAt: true, author: PERSON },
      });
  }
}

/** Khóa tài khoản và mọi phiên đăng nhập của người đó. Không khóa được Admin, kể cả chính mình. */
async function banUser(tx: Prisma.TransactionClient, userId: string) {
  const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user) throw new NotFoundError('Không tìm thấy người dùng.');
  if (user.role === 'ADMIN') throw new ForbiddenError('Không thể khóa tài khoản Admin.');
  await tx.user.update({ where: { id: userId }, data: { status: 'BANNED' } });
  await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** Xóa mềm, giống khi tác giả tự xóa. Đã xóa từ trước thì giữ nguyên thời điểm cũ. */
async function removeContent(tx: Prisma.TransactionClient, type: ReportTargetType, id: string) {
  const change = { where: { id, deletedAt: null }, data: { deletedAt: new Date() } };
  if (type === 'POST') await tx.post.updateMany(change);
  if (type === 'COMMENT') await tx.comment.updateMany(change);
}

/** Người bị khóa: chính người bị báo cáo, hoặc tác giả của nội dung bị báo cáo. */
async function userToBan(tx: Prisma.TransactionClient, type: ReportTargetType, id: string): Promise<string> {
  if (type === 'USER') return id;
  const find = { where: { id }, select: { authorId: true } };
  const content = type === 'POST' ? await tx.post.findUnique(find) : await tx.comment.findUnique(find);
  if (!content) throw new NotFoundError('Không tìm thấy nội dung bị báo cáo.');
  return content.authorId;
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

  /** RESOLVED đóng luôn các báo cáo khác còn mở về cùng đối tượng. */
  static async handle(id: string, adminId: string, dto: HandleReportDto) {
    const { targetType, targetId } = await findReport(id);
    if (!allowedActions(targetType).includes(dto.action)) {
      throw new BadRequestError('Hình thức xử lý không phù hợp với loại đối tượng này.');
    }

    await prisma.$transaction(async (tx) => {
      // Khóa mọi báo cáo về đối tượng này: hai Admin xử lý cùng lúc phải chạy lần lượt.
      await tx.$queryRaw`SELECT id FROM reports WHERE target_id = ${targetId} ORDER BY id FOR UPDATE`;
      const { status } = await tx.report.findUniqueOrThrow({ where: { id }, select: { status: true } });
      if (!canTransition(status, dto.status)) {
        throw new BadRequestError(`Không thể chuyển báo cáo từ ${status} sang ${dto.status}.`);
      }

      if (dto.action === 'REMOVE_CONTENT') await removeContent(tx, targetType, targetId);
      if (dto.action === 'BAN_USER') {
        // Khóa tác giả thì gỡ luôn nội dung bị báo cáo (báo cáo về USER: không có gì để gỡ).
        await removeContent(tx, targetType, targetId);
        await banUser(tx, await userToBan(tx, targetType, targetId));
      }
      if (dto.action === 'CLOSE_SPACE') await closeSpace(tx, targetId);

      await tx.report.updateMany({
        where:
          dto.status === 'RESOLVED' ? { targetType, targetId, status: { in: ['PENDING', 'REVIEWED'] } } : { id },
        data: { status: dto.status, resolutionNote: dto.note, handledById: adminId, handledAt: new Date() },
      });
    });
    return AdminReportService.getDetail(id);
  }
}
