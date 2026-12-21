import { prisma } from '../db/client.js';
import { NEWEST_FIRST } from '../utils/cursor.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { skipTake, toPaged } from '../utils/pagination.js';
import type { AdminCommunitiesQuery, ReviewCommunityDto } from '../validations/admin.validation.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const PERSON = { select: { id: true, fullName: true } } as const;
const ACTIVE_MEMBERS = { select: { members: { where: { status: 'ACTIVE' } } } } as const;
const COMMUNITY_SELECT = {
  id: true,
  name: true,
  description: true,
  type: true,
  visibility: true,
  status: true,
  subjectCode: true,
  createdAt: true,
  university: { select: { id: true, name: true } },
  createdBy: PERSON,
  _count: ACTIVE_MEMBERS,
} as const;

/** Đổi _count của Prisma thành memberCount cho FE. */
function withMemberCount<T extends { _count: { members: number } }>({ _count, ...row }: T) {
  return { ...row, memberCount: _count.members };
}

export class AdminService {
  /** activeUsers = người có đăng nhập hoặc làm mới phiên trong 7 ngày qua. */
  static async stats() {
    const since = new Date(Date.now() - WEEK_MS);
    const [totalUsers, totalCommunities, totalSpaces, activeUsers, pendingReports] = await Promise.all([
      prisma.user.count(),
      prisma.community.count({ where: { status: 'ACTIVE' } }),
      prisma.space.count({ where: { status: 'ACTIVE' } }),
      prisma.user.count({ where: { refreshTokens: { some: { createdAt: { gte: since } } } } }),
      prisma.report.count({ where: { status: 'PENDING' } }),
    ]);
    // totalPosts: đếm thật khi có model Post.
    return { totalUsers, totalPosts: 0, totalCommunities, totalSpaces, activeUsers, pendingReports };
  }

  static async listCommunities(query: AdminCommunitiesQuery) {
    const where = {
      status: query.status,
      type: query.type,
      name: { contains: query.q, mode: 'insensitive' as const },
    };
    const [total, rows] = await Promise.all([
      prisma.community.count({ where }),
      prisma.community.findMany({ where, select: COMMUNITY_SELECT, orderBy: NEWEST_FIRST, ...skipTake(query) }),
    ]);
    return toPaged(rows.map(withMemberCount), total, query);
  }

  /** Từ chối thì đổi slug, để người khác đề xuất lại được tên này (giống khi lưu trữ). */
  static async reviewCommunity(id: string, { decision }: ReviewCommunityDto) {
    const { count } = await prisma.community.updateMany({
      where: { id, status: 'PENDING_APPROVAL' },
      data: decision === 'APPROVE' ? { status: 'ACTIVE' } : { status: 'REJECTED', slug: `rejected:${id}` },
    });
    const community = await prisma.community.findUnique({ where: { id }, select: COMMUNITY_SELECT });
    if (!community) throw new NotFoundError('Không tìm thấy cộng đồng.');
    if (count === 0) throw new BadRequestError('Cộng đồng này không ở trạng thái chờ duyệt.');
    return withMemberCount(community);
  }
}
