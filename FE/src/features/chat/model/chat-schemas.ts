import { z } from 'zod';

export const groupRoleSchema = z.enum(['OWNER', 'MODERATOR', 'MEMBER']);
export type GroupRole = z.infer<typeof groupRoleSchema>;

export const ROLE_LABELS: Record<GroupRole, string> = { OWNER: 'Trưởng nhóm', MODERATOR: 'Điều hành', MEMBER: 'Thành viên' };

/** Màu của nhãn nhỏ (badge) cạnh tên kênh, vai trò, số đếm. */
export const toneSchema = z.enum(['accent', 'green', 'purple', 'red', 'muted', 'solid']);
export type Tone = z.infer<typeof toneSchema>;

const badgeSchema = z.object({ text: z.string(), tone: toneSchema });
export type Badge = z.infer<typeof badgeSchema>;

/** Icon có sẵn cho kênh; không có thì hiện dấu #. */
export const channelIconSchema = z.enum([
  'hash', 'pin', 'members', 'link', 'folder', 'terminal', 'server', 'palette', 'megaphone', 'calendar',
]);
export type ChannelIcon = z.infer<typeof channelIconSchema>;

export const channelSchema = z.object({
  id: z.string(),
  name: z.string(),
  icon: channelIconSchema.nullable(),
  /** Emoji thay icon (kênh của cộng đồng môn học dùng emoji). */
  emoji: z.string().nullable(),
  badge: badgeSchema.nullable(),
  hasUnread: z.boolean(),
});
export type Channel = z.infer<typeof channelSchema>;

export const memberPreviewSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
});
export type MemberPreview = z.infer<typeof memberPreviewSchema>;

/**
 * Phòng chat: Space của nhóm (SPACE) hoặc cộng đồng môn học (COMMUNITY).
 * Hai loại dùng chung cấu trúc Channel → Message theo SRS.
 */
export const chatRoomSchema = z.object({
  id: z.string(),
  kind: z.enum(['SPACE', 'COMMUNITY']),
  name: z.string(),
  badge: badgeSchema,
  subtitle: z.string(),
  description: z.string(),
  channelGroups: z.array(
    z.object({ id: z.string(), name: z.string(), channels: z.array(channelSchema) }),
  ),
  memberCount: z.number(),
  memberPreview: z.array(memberPreviewSchema),
  /** Nhãn dưới lời chào kênh (chỉ cộng đồng môn học). */
  highlights: z.array(z.object({ icon: z.enum(['abet', 'syllabus', 'rules']), text: z.string() })),
  /** F09: vai trò người xem trong phòng (null = chưa tham gia) và có gửi tin được không. */
  viewerRole: groupRoleSchema.nullable().default(null),
  canPost: z.boolean().default(true),
});
export type ChatRoom = z.infer<typeof chatRoomSchema>;

/** Mục ở thanh bên trái của app: các cộng đồng và nhóm người dùng đang tham gia. */
export const roomSummarySchema = z.object({
  id: z.string(),
  kind: z.enum(['SPACE', 'COMMUNITY']),
  name: z.string(),
  badge: badgeSchema,
});
export type RoomSummary = z.infer<typeof roomSummarySchema>;

/** openapi `Attachment` (cùng hình với đính kèm bài viết F04). */
export const attachmentSchema = z.object({
  id: z.string(),
  kind: z.enum(['IMAGE', 'FILE']),
  url: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  size: z.number(),
});
export type Attachment = z.infer<typeof attachmentSchema>;

/** Thẻ xem trước của bài viết được chia sẻ vào chat. */
export const sharedPostSchema = z.object({
  id: z.string(),
  type: z.string(),
  title: z.string().nullable(),
  excerpt: z.string(),
  authorName: z.string(),
  authorAvatarUrl: z.string().nullable(),
  imageUrl: z.string().nullable(),
  isDeleted: z.boolean(),
});
export type SharedPost = z.infer<typeof sharedPostSchema>;

/** openapi `Message` (F09). */
export const messageSchema = z.object({
  id: z.string(),
  channelId: z.string(),
  /** Chỉ có với tin của chính mình: khớp tin "đang gửi" (BR-F09-10). */
  clientId: z.string().nullable(),
  author: z.object({
    id: z.string(),
    fullName: z.string(),
    avatarUrl: z.string().nullable(),
    universityName: z.string().nullable().default(null),
  }),
  authorRole: groupRoleSchema.nullable(),
  content: z.string(),
  attachments: z.array(attachmentSchema),
  replyTo: z
    .object({ id: z.string(), authorName: z.string(), excerpt: z.string(), isDeleted: z.boolean() })
    .nullable(),
  isEdited: z.boolean(),
  isDeleted: z.boolean(),
  /** Người được nhắc (@Tên) trong tin. */
  mentions: z.array(z.object({ id: z.string(), fullName: z.string() })).optional(),
  /** Tin chia sẻ một bài viết: thẻ xem trước bài. Bài đã xóa thì chỉ còn id và isDeleted. */
  sharedPost: sharedPostSchema.nullable().optional(),
  /** Owner / Moderator ghim lên đầu kênh; null = không ghim. */
  pinnedAt: z.string().nullable().default(null),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Message = z.infer<typeof messageSchema>;

/** Mỗi kênh ghim tối đa 3 tin (giống BE). */
export const MAX_PINNED_MESSAGES = 3;
export const pinListSchema = z.object({ items: z.array(messageSchema) });

export const messagePageSchema = z.object({ items: z.array(messageSchema), hasMore: z.boolean() });
export type MessagePage = z.infer<typeof messagePageSchema>;

export interface MessageQuery {
  before?: string;
  after?: string;
  limit?: number;
}

export interface SendMessageInput {
  clientId: string;
  content: string;
  replyToId: string | null;
  attachmentIds: string[];
  /** Người được nhắc (@Tên); người ngoài nhóm BE bỏ qua. */
  mentionIds?: string[];
}

/** GET /channels/:id/members: thành viên của nhóm chứa kênh, chia trực tuyến / ngoại tuyến. */
export const channelMemberSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  role: groupRoleSchema.nullable(),
});
export type ChannelMember = z.infer<typeof channelMemberSchema>;

export const channelMembersSchema = z.object({
  onlineCount: z.number(),
  offlineCount: z.number(),
  online: z.array(channelMemberSchema),
  offline: z.array(channelMemberSchema),
});
export type ChannelMembers = z.infer<typeof channelMembersSchema>;

/** Mức thông báo tin nhắn của một nhóm. */
export const notifyLevelSchema = z.enum(['ALL', 'MENTIONS', 'NONE']);
export type NotifyLevel = z.infer<typeof notifyLevelSchema>;
export type GroupKind = 'SPACE' | 'COMMUNITY';

/** Chưa chỉnh gì: Space báo mọi tin, cộng đồng chỉ báo khi được nhắc tên (khớp BE). */
export const DEFAULT_NOTIFY_LEVEL: Record<GroupKind, NotifyLevel> = { SPACE: 'ALL', COMMUNITY: 'MENTIONS' };

export const notificationSettingSchema = z.object({
  kind: z.enum(['SPACE', 'COMMUNITY']),
  groupId: z.string(),
  level: notifyLevelSchema,
  mutedUntil: z.string().nullable(),
});
export type NotificationSetting = z.infer<typeof notificationSettingSchema>;

/** Số phút tắt tiếng, 'forever' = đến khi bật lại, null = bật lại tiếng. */
export type MuteFor = number | 'forever' | null;

/** Sự kiện GROUP_MESSAGE: tin mới trong nhóm mà người dùng cần được báo. */
export const groupMessageEventSchema = z.object({
  kind: z.enum(['SPACE', 'COMMUNITY']),
  groupId: z.string(),
  groupName: z.string(),
  channelId: z.string(),
  channelName: z.string(),
  messageId: z.string(),
  authorName: z.string(),
  excerpt: z.string(),
  mentioned: z.boolean(),
});
export type GroupMessageEvent = z.infer<typeof groupMessageEventSchema>;

/** Đang tắt tiếng (mutedUntil còn trong tương lai). */
export const isMuted = (setting: Pick<NotificationSetting, 'mutedUntil'> | undefined, now = Date.now()) =>
  Boolean(setting?.mutedUntil && new Date(setting.mutedUntil).getTime() > now);

const readerSchema = z.object({ id: z.string(), fullName: z.string(), avatarUrl: z.string().nullable() });
export type Reader = z.infer<typeof readerSchema>;

/** F13: một người đã đọc tới tin nào. */
const channelReadSchema = z.object({ user: readerSchema, messageId: z.string() });
export const channelReadsSchema = z.object({ items: z.array(channelReadSchema) });
export type ChannelRead = z.infer<typeof channelReadSchema>;

/** Sự kiện server đẩy xuống (spec F09 mục 8.2). */
export type ChatEvent =
  | { type: 'MESSAGE_CREATED' | 'MESSAGE_UPDATED'; message: Message }
  | { type: 'MESSAGE_DELETED'; channelId: string; messageId: string }
  | { type: 'CHANNEL_ACCESS_REVOKED'; channelId: string; reason: 'KICKED' | 'BANNED' | 'LEFT' | 'CHANNEL_DELETED' }
  /** F13: có người gõ / ngừng gõ. Server không gửi cho chính người gõ. */
  | { type: 'TYPING'; channelId: string; userId: string; fullName: string; typing: boolean }
  /** F13: mốc đọc của một người đổi. */
  | { type: 'CHANNEL_READ'; channelId: string; user: Reader; messageId: string }
  /** F13: người này không còn trong nhóm. */
  | { type: 'CHANNEL_READ'; channelId: string; user: { id: string }; messageId: null };

/** Trạng thái kết nối realtime: `reconnected` = vừa kết nối lại, cần lấy tin bị lỡ (BR-F09-12). */
export type ConnectionStatus = 'connected' | 'reconnecting' | 'reconnected';

export const MESSAGE_MAX_LENGTH = 4000;
export const MESSAGE_MAX_ATTACHMENTS = 5;
export const MESSAGE_PAGE_SIZE = 30;
