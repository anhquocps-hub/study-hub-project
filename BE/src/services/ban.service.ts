import { Prisma, UserStatus } from '@prisma/client';
import { prisma } from '../db/client.js';
import { isBanExpired, type BanState } from '../policies/user.policy.js';

/**
 * Thu hồi mọi phiên đăng nhập (refresh token) của người vừa bị khóa, để không làm mới phiên được nữa.
 * Ý tưởng lấy từ PR #35 (T46n).
 */
export async function revokeSessions(db: Prisma.TransactionClient, userId: string): Promise<void> {
  await db.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
}

/** BR-F12-16: mở mọi khóa tạm thời đã hết hạn. Gọi trước khi trả danh sách, chi tiết, thống kê người dùng cho admin. */
export async function liftExpiredBans(now = new Date()): Promise<void> {
  await prisma.user.updateMany({
    where: { status: UserStatus.BANNED, bannedUntil: { lte: now } },
    data: { status: UserStatus.ACTIVE, bannedUntil: null },
  });
}

/** BR-F12-16 cho một người (lúc đăng nhập, làm mới phiên, mỗi request): hết hạn thì mở và trả bản đã mở. */
export async function liftIfExpired<T extends BanState & { id: string }>(user: T, now = new Date()): Promise<T> {
  if (!isBanExpired(user, now)) return user;
  await prisma.user.update({ where: { id: user.id }, data: { status: UserStatus.ACTIVE, bannedUntil: null } });
  return { ...user, status: UserStatus.ACTIVE, bannedUntil: null };
}
