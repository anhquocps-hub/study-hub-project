import { readdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../db/client.js';
import { UPLOAD_DIR } from './upload.service.js';

const HOUR = 60 * 60 * 1000;
const BATCH = 200;

/** BR-F04-17: file tải lên mà không gắn vào bài hay tin sau ngần này giờ thì bị xóa. Mặc định 24. */
export function orphanHours(): number {
  const hours = Number(process.env.UPLOAD_ORPHAN_HOURS);
  return Number.isFinite(hours) && hours > 0 ? hours : 24;
}

const removeFile = (name: string) => unlink(path.join(UPLOAD_DIR, name)).catch(() => undefined);

/**
 * Xóa bản ghi upload mồ côi (không thuộc bài, không thuộc tin) cũ hơn `cutoff`, rồi xóa file của chúng.
 * DELETE … RETURNING trong một câu lệnh: file vừa được gắn vào bài trong lúc dọn không bị xóa nhầm.
 */
async function removeOrphanRows(cutoff: Date): Promise<number> {
  let removed = 0;
  for (;;) {
    const rows = await prisma.$queryRaw<{ stored_name: string }[]>`
      DELETE FROM uploads
      WHERE id IN (
        SELECT id FROM uploads
        WHERE post_id IS NULL AND message_id IS NULL AND created_at < ${cutoff}
        LIMIT ${BATCH}
      )
      RETURNING stored_name`;
    await Promise.all(rows.map((r) => removeFile(r.stored_name)));
    removed += rows.length;
    if (rows.length < BATCH) return removed;
  }
}

/**
 * File nằm trên đĩa mà không có bản ghi (upload lỗi giữa chừng, bản ghi bị xóa tay…), cũ hơn `cutoff`.
 * Bỏ qua thư mục con (ảnh hồ sơ ở uploads/profile tự dọn khi đổi ảnh) và file ẩn như .gitkeep.
 */
async function removeStrayFiles(cutoff: Date): Promise<number> {
  const entries = await readdir(UPLOAD_DIR, { withFileTypes: true }).catch(() => []);
  const candidates: string[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const info = await stat(path.join(UPLOAD_DIR, entry.name)).catch(() => null);
    if (info && info.mtime < cutoff) candidates.push(entry.name);
  }

  let removed = 0;
  for (let i = 0; i < candidates.length; i += BATCH) {
    const names = candidates.slice(i, i + BATCH);
    const known = await prisma.upload.findMany({ where: { storedName: { in: names } }, select: { storedName: true } });
    const keep = new Set(known.map((u) => u.storedName));
    const stray = names.filter((name) => !keep.has(name));
    await Promise.all(stray.map(removeFile));
    removed += stray.length;
  }
  return removed;
}

export interface CleanupResult {
  orphanUploads: number;
  strayFiles: number;
  schoolChallenges: number;
  resetTokens: number;
  signups: number;
}

/** Dọn dữ liệu tạm đã hết dùng. Chạy lúc server khởi động, mỗi giờ một lần, và bằng `npm run uploads:cleanup`. */
export async function runCleanup(now = new Date()): Promise<CleanupResult> {
  const cutoff = new Date(now.getTime() - orphanHours() * HOUR);
  const dayAgo = new Date(now.getTime() - 24 * HOUR);
  const orphanUploads = await removeOrphanRows(cutoff);
  const strayFiles = await removeStrayFiles(cutoff);
  // Mã xác minh trường và mã đặt lại mật khẩu hết hạn quá một ngày thì không còn dùng để đếm giới hạn gửi nữa.
  const { count: schoolChallenges } = await prisma.schoolEmailChallenge.deleteMany({ where: { expiresAt: { lt: dayAgo } } });
  const { count: resetTokens } = await prisma.passwordResetToken.deleteMany({ where: { expiresAt: { lt: dayAgo } } });
  // BR-F14b-03: đăng ký chờ quá 24 giờ, kể cả mật khẩu đã băm trong đó.
  const { count: signups } = await prisma.signupChallenge.deleteMany({ where: { createdAt: { lt: dayAgo } } });
  return { orphanUploads, strayFiles, schoolChallenges, resetTokens, signups };
}

/** Chạy ngay rồi lặp mỗi giờ; timer không giữ tiến trình sống (unref). */
export function scheduleCleanup(): () => void {
  const tick = () =>
    runCleanup()
      .then((r) => {
        if (Object.values(r).some((n) => n > 0)) console.log('Cleanup', r);
      })
      .catch((error: unknown) => console.error('Cleanup failed', error));
  void tick();
  const timer = setInterval(tick, HOUR);
  timer.unref();
  return () => clearInterval(timer);
}
