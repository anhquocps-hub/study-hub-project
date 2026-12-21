import { prisma } from '../db/client.js';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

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
}
