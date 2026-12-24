import { Role, UserStatus } from '@prisma/client';
import { prisma } from '../db/client.js';
import { statusChange } from '../policies/user.policy.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { liftExpiredBans, revokeSessions } from './ban.service.js';
import { userSummary } from './post.service.js';

export interface UserQueryOptions {
  page?: number;
  limit?: number;
  search?: string;
  role?: Role;
  status?: UserStatus;
  /** BR-F12-17 */
  universityId?: string;
}

export class UserService {
  static async listUsers(options: UserQueryOptions) {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.max(1, Math.min(100, options.limit ?? 20));
    const skip = (page - 1) * limit;

    await liftExpiredBans();
    const where: Record<string, unknown> = {};

    if (options.universityId) {
      where.universityId = options.universityId;
    }

    if (options.role) {
      where.role = options.role;
    }

    if (options.status) {
      where.status = options.status;
    }

    if (options.search) {
      where.OR = [
        { fullName: { contains: options.search, mode: 'insensitive' } },
        { email: { contains: options.search, mode: 'insensitive' } },
        { studentId: { contains: options.search, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        skip,
        take: limit,
        select: {
          id: true,
          email: true,
          fullName: true,
          studentId: true,
          role: true,
          status: true,
          bannedUntil: true,
          profileCompleted: true,
          createdAt: true,
          university: { select: { id: true, name: true } },
          schoolVerification: { select: { universityId: true, email: true, verifiedAt: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    return {
      // F14: admin thấy email trường đã xác minh; xác minh cho trường cũ (đã đổi trường) coi như không có.
      items: items.map(({ schoolVerification: v, ...u }) => ({
        ...u,
        schoolVerification:
          v && v.universityId === u.university?.id ? { email: v.email, verifiedAt: v.verifiedAt } : null,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Gợi ý người để gắn thẻ (@tên) trong bài viết: mọi user đã đăng nhập đều gọi được.
   * Chỉ trả thông tin công khai (không có email), bỏ chính mình và tài khoản bị khóa; cùng trường xếp trước.
   */
  static async searchForMention(actorId: string, rawQuery: string, rawLimit: number) {
    const q = rawQuery.trim().slice(0, 50);
    if (!q) return [];
    const limit = Number.isInteger(rawLimit) ? Math.min(Math.max(rawLimit, 1), 10) : 8;
    const actor = await prisma.user.findUnique({ where: { id: actorId }, select: { universityId: true } });
    const rows = await prisma.user.findMany({
      where: { id: { not: actorId }, status: UserStatus.ACTIVE, fullName: { contains: q, mode: 'insensitive' } },
      select: { id: true, fullName: true, universityId: true, university: { select: { name: true } }, profile: { select: { avatarUrl: true } } },
      orderBy: { fullName: 'asc' },
      take: 30,
    });
    const sameSchool = (u: { universityId: string | null }) => (actor?.universityId && u.universityId === actor.universityId ? 0 : 1);
    return rows
      .sort((a, b) => sameSchool(a) - sameSchool(b))
      .slice(0, limit)
      .map(userSummary);
  }

  static async getUserById(userId: string) {
    await liftExpiredBans();
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        studentId: true,
        role: true,
        status: true,
        bannedUntil: true,
        profileCompleted: true,
        createdAt: true,
        university: { select: { id: true, name: true } },
        profile: true,
        schoolVerification: { select: { universityId: true, email: true, verifiedAt: true } },
      },
    });

    if (!user) {
      throw new NotFoundError('Không tìm thấy người dùng này.');
    }

    // F14: chỉ tính xác minh cho trường đang chọn.
    const { schoolVerification: v, ...rest } = user;
    return {
      ...rest,
      schoolVerification: v && v.universityId === user.university?.id ? { email: v.email, verifiedAt: v.verifiedAt } : null,
    };
  }

  static async updateUserStatus(userId: string, status: UserStatus, actorId: string, durationDays?: number) {
    if (userId === actorId && status !== UserStatus.ACTIVE) {
      throw new BadRequestError('Không thể tự khóa tài khoản của chính mình.');
    }
    const change = statusChange(status, durationDays);
    if (change === 'DURATION_WITHOUT_BAN') {
      throw new BadRequestError('Chỉ khóa tài khoản mới có thời hạn.', { durationDays: 'Bỏ thời hạn khi mở khóa.' });
    }
    if (change === 'DURATION_OUT_OF_RANGE') {
      throw new BadRequestError('Thời hạn khóa không hợp lệ.', { durationDays: 'Thời hạn từ 1 đến 30 ngày.' });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundError('Không tìm thấy người dùng.');
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({
        where: { id: userId },
        data: change,
        select: { id: true, email: true, fullName: true, role: true, status: true, bannedUntil: true },
      });
      if (change.status === UserStatus.BANNED) await revokeSessions(tx, userId);
      return updated;
    });
  }

  static async updateUserRole(userId: string, role: Role, actorId: string) {
    if (userId === actorId && role !== Role.ADMIN) {
      throw new BadRequestError('Không thể tự gỡ quyền quản trị viên của chính mình.');
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new NotFoundError('Không tìm thấy người dùng.');
    }

    return prisma.user.update({
      where: { id: userId },
      data: { role },
      select: { id: true, email: true, fullName: true, role: true, status: true },
    });
  }
}
