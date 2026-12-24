import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { prisma } from '../db/client.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { UPLOAD_DIR } from './upload.service.js';

/**
 * Ảnh đại diện và ảnh bìa hồ sơ (F02, BR-F02-10).
 * Lưu ở thư mục riêng `uploads/profile/`, không tạo bản ghi Upload: bảng đó dành cho file đính kèm bài / tin,
 * và việc dọn file mồ côi sau này không được đụng vào ảnh hồ sơ.
 */
export const PROFILE_DIR = path.join(UPLOAD_DIR, 'profile');
mkdirSync(PROFILE_DIR, { recursive: true });

export const PROFILE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
/** Không nhận GIF: FE cắt ảnh bằng canvas nên ảnh động sẽ thành ảnh tĩnh. */
const ALLOWED: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
};
const UNSUPPORTED = 'Chỉ nhận ảnh JPEG, PNG hoặc WebP, tối đa 5 MB.';
const PUBLIC_PREFIX = '/files/profile/';

export type ProfileImageKind = 'avatar' | 'cover';
const FIELD = { avatar: 'avatarUrl', cover: 'coverUrl' } as const;

export const uploadProfileImage = multer({
  storage: multer.diskStorage({
    destination: PROFILE_DIR,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: PROFILE_IMAGE_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED[file.mimetype]?.includes(ext)) return cb(new BadRequestError(UNSUPPORTED, { file: UNSUPPORTED }));
    cb(null, true);
  },
}).single('file');

/** Lỗi multer → 400 tiếng Việt. */
export function toProfileImageError(error: unknown): unknown {
  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'Ảnh vượt quá 5 MB.' : 'Không đọc được ảnh gửi lên.';
    return new BadRequestError(message, { file: message });
  }
  return error;
}

/** Chỉ xóa file do chính tính năng này lưu (ảnh seed có thể là URL ngoài). */
export async function removeStored(url: string | null | undefined) {
  if (!url?.startsWith(PUBLIC_PREFIX)) return;
  const name = path.basename(url);
  await unlink(path.join(PROFILE_DIR, name)).catch(() => undefined);
}

export class ProfileMediaService {
  /** Đặt ảnh mới, xóa file ảnh cũ. Trả URL ảnh mới. */
  static async set(userId: string, kind: ProfileImageKind, file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestError('Vui lòng chọn ảnh.', { file: 'Vui lòng chọn ảnh.' });
    const field = FIELD[kind];
    const url = `${PUBLIC_PREFIX}${file.filename}`;
    try {
      const before = await prisma.profile.findUnique({ where: { userId }, select: { [field]: true } });
      await prisma.profile.upsert({ where: { userId }, create: { userId, [field]: url }, update: { [field]: url } });
      await removeStored((before as Record<string, string | null> | null)?.[field]);
    } catch (error) {
      await unlink(file.path).catch(() => undefined);
      throw error;
    }
  }

  /** Gỡ ảnh: quay về ảnh mặc định (chữ cái đầu tên / dải màu). Trả false nếu vốn không có ảnh. */
  static async remove(userId: string, kind: ProfileImageKind): Promise<boolean> {
    const field = FIELD[kind];
    const before = await prisma.profile.findUnique({ where: { userId }, select: { [field]: true } });
    const current = (before as Record<string, string | null> | null)?.[field];
    if (!current) return false;
    await prisma.profile.update({ where: { userId }, data: { [field]: null } });
    await removeStored(current);
    return true;
  }

  /** BR-F12-20: Admin gỡ ảnh vi phạm của người khác. Người dùng không tồn tại → 404. */
  static async adminRemove(userId: string, kind: ProfileImageKind) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new NotFoundError('Không tìm thấy người dùng.');
    await ProfileMediaService.remove(userId, kind);
  }
}
