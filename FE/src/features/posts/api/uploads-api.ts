import { request } from '../../../services/http-client';
import { attachmentSchema, type Attachment } from '../model/post-schemas';

/** POST /uploads (multipart, trường "file") → Attachment. Dùng cho bài viết, sau này cả tin nhắn. */
export async function uploadFile(file: File, signal?: AbortSignal): Promise<Attachment> {
  const body = new FormData();
  body.append('file', file);
  return attachmentSchema.parse(await request('/uploads', { method: 'POST', body, signal }));
}
