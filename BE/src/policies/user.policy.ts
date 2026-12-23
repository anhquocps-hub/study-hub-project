import type { UserStatus } from '@prisma/client';

/** BR-F12-15: thời hạn khóa tạm thời, tính bằng ngày. */
export const MIN_BAN_DAYS = 1;
export const MAX_BAN_DAYS = 30;
const DAY_MS = 86_400_000;

export interface BanState {
  status: UserStatus;
  bannedUntil: Date | null;
}

/** BR-F12-16: khóa tạm thời đã hết hạn thì tài khoản được mở lại. Khóa vĩnh viễn (không có hạn) không bao giờ hết. */
export function isBanExpired(user: BanState, now = new Date()): boolean {
  return user.status === 'BANNED' && user.bannedUntil !== null && user.bannedUntil.getTime() <= now.getTime();
}

/** Đang bị khóa thật (đã tính hạn): dùng thay cho `status === 'BANNED'` ở chỗ chặn đăng nhập. */
export function isBanned(user: BanState, now = new Date()): boolean {
  return user.status === 'BANNED' && !isBanExpired(user, now);
}

/**
 * BR-F12-15: dữ liệu ghi xuống khi admin đổi trạng thái. Mở khóa hay khóa vĩnh viễn thì xóa hạn.
 * Trả về lỗi dạng chuỗi khi `durationDays` không hợp lệ.
 */
export function statusChange(
  status: UserStatus,
  durationDays: number | undefined,
  now = new Date(),
): { status: UserStatus; bannedUntil: Date | null } | 'DURATION_WITHOUT_BAN' | 'DURATION_OUT_OF_RANGE' {
  if (durationDays === undefined) return { status, bannedUntil: null };
  if (status !== 'BANNED') return 'DURATION_WITHOUT_BAN';
  if (!Number.isInteger(durationDays) || durationDays < MIN_BAN_DAYS || durationDays > MAX_BAN_DAYS) return 'DURATION_OUT_OF_RANGE';
  return { status, bannedUntil: new Date(now.getTime() + durationDays * DAY_MS) };
}
