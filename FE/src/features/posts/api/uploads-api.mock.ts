// Mock upload, dùng khi posts chạy mock. Cùng chữ ký hàm với uploads-api.ts.
import { ApiError } from '../../../services/http-client';
import { mockDb } from '../../../test/mock-db';
import { ATTACHMENT_LIMITS, type Attachment } from '../model/post-schemas';
import { requireSession } from './posts-mock-store';

const IMAGE_TYPES: readonly string[] = ATTACHMENT_LIMITS.IMAGE.accept.split(',');
const FILE_EXTENSIONS: readonly string[] = ATTACHMENT_LIMITS.FILE.accept.split(',');

/** File đã "upload" trong tab này, để createPost / updatePost đổi id thành Attachment. */
const uploaded = new Map<string, Attachment>();

export function resolveMockUploads(ids: string[]): Attachment[] {
  return ids.flatMap((id) => uploaded.get(id) ?? []);
}

export async function uploadFile(file: File, signal?: AbortSignal): Promise<Attachment> {
  await mockDb.delay(400);
  signal?.throwIfAborted();
  requireSession();
  const isImage = IMAGE_TYPES.includes(file.type);
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!isImage && !FILE_EXTENSIONS.includes(extension)) {
    throw new ApiError(400, 'Chỉ nhận ảnh JPEG, PNG, WebP, GIF và file PDF, DOCX, PPTX, XLSX, ZIP.');
  }
  const limit = isImage ? ATTACHMENT_LIMITS.IMAGE.maxBytes : ATTACHMENT_LIMITS.FILE.maxBytes;
  if (file.size > limit) throw new ApiError(400, isImage ? 'Ảnh vượt quá 5 MB.' : 'File vượt quá 10 MB.');
  const attachment: Attachment = {
    id: crypto.randomUUID(),
    kind: isImage ? 'IMAGE' : 'FILE',
    // blob: URL chỉ sống trong tab hiện tại, đủ cho mock.
    url: typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : `blob:${file.name}`,
    fileName: file.name,
    mimeType: file.type,
    size: file.size,
  };
  uploaded.set(attachment.id, attachment);
  return attachment;
}
