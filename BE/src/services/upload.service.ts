import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import multer from 'multer';
import { prisma } from '../db/client.js';
import { BadRequestError } from '../utils/errors.js';
import { toAttachment } from './post.service.js';

/** Thư mục lưu file upload, phục vụ ở /files. Có thể đổi bằng UPLOAD_DIR. */
export const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR ?? 'uploads');
mkdirSync(UPLOAD_DIR, { recursive: true });

const MB = 1024 * 1024;
export const IMAGE_MAX_BYTES = 5 * MB;
export const FILE_MAX_BYTES = 10 * MB;

/** BR-F04-04: định dạng cho phép, theo cả mime và đuôi file. */
const ALLOWED: Record<string, { ext: string[]; kind: 'IMAGE' | 'FILE' }> = {
  'image/jpeg': { ext: ['.jpg', '.jpeg'], kind: 'IMAGE' },
  'image/png': { ext: ['.png'], kind: 'IMAGE' },
  'image/webp': { ext: ['.webp'], kind: 'IMAGE' },
  'image/gif': { ext: ['.gif'], kind: 'IMAGE' },
  'application/pdf': { ext: ['.pdf'], kind: 'FILE' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': { ext: ['.docx'], kind: 'FILE' },
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': { ext: ['.pptx'], kind: 'FILE' },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { ext: ['.xlsx'], kind: 'FILE' },
  'application/zip': { ext: ['.zip'], kind: 'FILE' },
  'application/x-zip-compressed': { ext: ['.zip'], kind: 'FILE' },
};

/** Đuôi file → mime chuẩn, dùng khi trình duyệt không biết loại file (thường gặp trên Windows chưa cài Office). */
const MIME_BY_EXT = new Map(
  Object.entries(ALLOWED).flatMap(([mime, rule]) => rule.ext.map((ext) => [ext, mime] as const)).reverse(),
);
const GENERIC_MIMES = new Set(['', 'application/octet-stream', 'binary/octet-stream']);

/** Mime chuẩn của file nếu được phép; null nếu không. Mime chung chung thì xét theo đuôi file. */
export function resolveMimeType(mimetype: string, fileName: string): string | null {
  const ext = path.extname(fileName).toLowerCase();
  if (ALLOWED[mimetype]?.ext.includes(ext)) return mimetype;
  return GENERIC_MIMES.has(mimetype) ? (MIME_BY_EXT.get(ext) ?? null) : null;
}

const UNSUPPORTED = 'Chỉ nhận ảnh JPEG, PNG, WebP, GIF (tối đa 5 MB) và file PDF, DOCX, PPTX, XLSX, ZIP (tối đa 10 MB).';

/** Trình duyệt gửi tên file UTF-8 nhưng busboy đọc theo latin1: đổi lại để giữ tên tiếng Việt. */
function decodeFileName(name: string): string {
  const utf8 = Buffer.from(name, 'latin1').toString('utf8');
  return utf8.includes('\uFFFD') ? name : utf8;
}

export const uploadSingle = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (_req, file, cb) => cb(null, `${randomUUID()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  limits: { fileSize: FILE_MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const mime = resolveMimeType(file.mimetype, file.originalname);
    if (!mime) return cb(new BadRequestError(UNSUPPORTED, { file: UNSUPPORTED }));
    file.mimetype = mime; // lưu mime chuẩn để /files trả đúng Content-Type
    cb(null, true);
  },
}).single('file');

/** Lỗi của multer (file quá lớn, sai tên trường…) → 400 với thông báo tiếng Việt. */
export function toUploadError(error: unknown): unknown {
  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE' ? 'File vượt quá 10 MB.' : 'Không đọc được file gửi lên.';
    return new BadRequestError(message, { file: message });
  }
  return error;
}

export class UploadService {
  static async save(ownerId: string, file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestError('Vui lòng chọn file.', { file: 'Vui lòng chọn file.' });
    const kind = ALLOWED[file.mimetype]?.kind ?? 'FILE';
    if (kind === 'IMAGE' && file.size > IMAGE_MAX_BYTES) {
      await unlink(file.path).catch(() => undefined);
      throw new BadRequestError('Ảnh vượt quá 5 MB.', { file: 'Ảnh vượt quá 5 MB.' });
    }
    const upload = await prisma.upload.create({
      data: {
        ownerId,
        kind,
        fileName: decodeFileName(file.originalname).slice(0, 200),
        mimeType: file.mimetype,
        size: file.size,
        storedName: file.filename,
      },
    });
    return toAttachment(upload);
  }
}
