import { z } from 'zod';

const messageField = z.string().trim().max(500, 'Lời nhắn tối đa 500 ký tự.').default('');

/** POST /posts/:postId/join-requests (openapi MessageInput). Body có thể bỏ trống. */
export const createJoinRequestSchema = z.object({ message: messageField });

/** POST /posts/:postId/invitations (openapi CreateInvitationRequest). */
export const createInvitationSchema = z.object({
  inviteeId: z.uuid('Người được mời không hợp lệ.'),
  message: messageField,
});
export type CreateInvitationDto = z.infer<typeof createInvitationSchema>;

const pageFields = { cursor: z.string().optional(), limit: z.string().optional() };

export const listJoinRequestsQuery = z.object({
  status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED']).optional(),
  ...pageFields,
});
export type ListJoinRequestsQuery = z.infer<typeof listJoinRequestsQuery>;

export const listInvitationsQuery = z.object({
  status: z.enum(['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED']).optional(),
  ...pageFields,
});
export type ListInvitationsQuery = z.infer<typeof listInvitationsQuery>;
