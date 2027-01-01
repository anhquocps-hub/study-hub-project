import { z } from 'zod';

/** POST /channels/:channelId/read (F13) */
export const markChannelReadSchema = z.object({
  messageId: z.uuid('messageId không hợp lệ.'),
});
