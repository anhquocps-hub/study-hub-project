import { z } from 'zod';

/** Thông tin người dùng gọn (không có email) mà BE trả về trong kết bạn / tin nhắn riêng. */
export const userSummarySchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  universityName: z.string().nullable(),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

/** Quan hệ của mình với một người: chưa gì / mình đã mời / họ mời mình / bạn bè. */
export const friendStatusSchema = z.enum(['NONE', 'OUTGOING', 'INCOMING', 'FRIENDS']);
export type FriendStatus = z.infer<typeof friendStatusSchema>;

export const friendshipSchema = z.object({ status: friendStatusSchema, requestId: z.string().nullable() });
export type Friendship = z.infer<typeof friendshipSchema>;

export const friendSchema = z.object({ user: userSummarySchema, since: z.string() });
export type Friend = z.infer<typeof friendSchema>;

export const friendRequestSchema = z.object({ id: z.string(), user: userSummarySchema, createdAt: z.string() });
export type FriendRequest = z.infer<typeof friendRequestSchema>;

export const friendRequestsSchema = z.object({
  incoming: z.array(friendRequestSchema),
  outgoing: z.array(friendRequestSchema),
});
export type FriendRequests = z.infer<typeof friendRequestsSchema>;

/** Cuộc trò chuyện 1-1. Tin nhắn đọc / gửi qua Chat API bằng channelId. */
export const conversationSchema = z.object({
  id: z.string(),
  channelId: z.string(),
  user: userSummarySchema,
  lastMessage: z.object({ content: z.string(), fromMe: z.boolean(), createdAt: z.string() }).nullable(),
  unread: z.boolean(),
  /** F13: lần cuối người kia đọc, để hiện "Đã xem"; null = chưa đọc. */
  otherReadAt: z.string().nullable(),
  /** false khi hai người không còn là bạn bè: chỉ đọc lại được tin cũ. */
  canMessage: z.boolean(),
});
export type Conversation = z.infer<typeof conversationSchema>;
