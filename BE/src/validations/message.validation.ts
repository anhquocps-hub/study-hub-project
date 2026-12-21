import { z } from 'zod';

export const MESSAGE_MAX_LENGTH = 4000;
export const MESSAGE_MAX_ATTACHMENTS = 5;
export const MESSAGE_PAGE_SIZE = 30;

const content = z
  .string({ error: 'Nội dung phải là chuỗi.' })
  .trim()
  .max(MESSAGE_MAX_LENGTH, `Tin nhắn tối đa ${MESSAGE_MAX_LENGTH} ký tự.`);

/** BR-F09-06, BR-F09-08, BR-F09-10. Nội dung rỗng được nếu có đính kèm: kiểm tra ở refine. */
export const sendMessageSchema = z
  .object({
    clientId: z.uuid('clientId không hợp lệ.'),
    content: content.default(''),
    replyToId: z.uuid('replyToId không hợp lệ.').nullish().transform((v) => v ?? null),
    attachmentIds: z
      .array(z.uuid('Mã tệp không hợp lệ.'))
      .max(MESSAGE_MAX_ATTACHMENTS, `Mỗi tin tối đa ${MESSAGE_MAX_ATTACHMENTS} tệp đính kèm.`)
      .default([])
      .transform((ids) => [...new Set(ids)]),
  })
  .refine((v) => v.content.length > 0 || v.attachmentIds.length > 0, {
    path: ['content'],
    message: 'Hãy nhập nội dung hoặc đính kèm tệp.',
  });

export const updateMessageSchema = z.object({ content });

export const listMessagesQuery = z
  .object({
    before: z.uuid('before không hợp lệ.').optional(),
    after: z.uuid('after không hợp lệ.').optional(),
    limit: z.coerce.number().int().min(1).max(100).default(MESSAGE_PAGE_SIZE),
  })
  .refine((v) => !(v.before && v.after), { path: ['before'], message: 'Chỉ truyền một trong before hoặc after.' });

export type SendMessageDto = z.infer<typeof sendMessageSchema>;
export type ListMessagesQuery = z.infer<typeof listMessagesQuery>;
