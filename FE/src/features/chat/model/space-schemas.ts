import { z } from 'zod';
import { groupRoleSchema } from './chat-schemas';

/** GET /spaces/:id/members (F08). */
export const spaceMemberSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  role: groupRoleSchema,
  joinedAt: z.string(),
});
export type SpaceMember = z.infer<typeof spaceMemberSchema>;

/** POST /spaces/:id/transfer-ownership (F15): vai trò mới của những người vừa đổi. */
export const roleChangesSchema = z.object({ members: z.array(z.object({ id: z.string(), role: groupRoleSchema })) });
export type RoleChanges = z.infer<typeof roleChangesSchema>;

export const spaceChannelSchema = z.object({
  id: z.string(),
  name: z.string(),
  position: z.number(),
  isDefault: z.boolean(),
});
export type SpaceChannel = z.infer<typeof spaceChannelSchema>;

/** Khớp BE: 2–32 ký tự, chữ thường không dấu, số, dấu gạch ngang. */
export const channelNameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]{2,32}$/, 'Tên kênh dài 2–32 ký tự, chỉ gồm chữ không dấu, số và dấu gạch ngang.')
  .regex(/[a-z0-9]/, 'Tên kênh cần có ít nhất một chữ cái hoặc chữ số.');

const RANK = { OWNER: 3, MODERATOR: 2, MEMBER: 1 } as const;

/** Giống `group.policy.ts` của BE: kick / ban / đổi vai trò chỉ với người cấp thấp hơn. */
export function canManage(actor: SpaceMember['role'] | null, target: SpaceMember['role']) {
  return actor !== null && actor !== 'MEMBER' && RANK[actor] > RANK[target];
}

// ---- Tự tạo Space, trang /spaces, lời mời và link mời (mở rộng F08) ----

/** Khớp BE: 3–80 ký tự, có ít nhất một chữ cái hoặc chữ số. */
export const spaceNameSchema = z
  .string()
  .trim()
  .min(3, 'Tên nhóm cần ít nhất 3 ký tự.')
  .max(80, 'Tên nhóm tối đa 80 ký tự.')
  .regex(/[\p{L}\p{N}]/u, 'Tên nhóm cần có ít nhất một chữ cái hoặc chữ số.');

export const SPACE_DESCRIPTION_MAX = 1000;
export const SPACE_MEMBER_LIMIT = 50;

/** GET /me/spaces/overview: thẻ nhóm của trang /spaces. */
export const spaceCardSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  status: z.enum(['ACTIVE', 'CLOSED']),
  origin: z.enum(['RECRUITMENT', 'STANDALONE']),
  viewerRole: groupRoleSchema,
  memberCount: z.number(),
  onlineCount: z.number(),
  lastMessage: z.object({ authorName: z.string(), excerpt: z.string(), createdAt: z.string() }).nullable(),
  createdAt: z.string(),
  closedAt: z.string().nullable(),
});
export type SpaceCard = z.infer<typeof spaceCardSchema>;

const personSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  universityName: z.string().nullable().optional(),
});

export const inviteCandidateSchema = z.object({
  user: personSchema,
  state: z.enum(['AVAILABLE', 'MEMBER', 'INVITED', 'BANNED']),
});
export type InviteCandidate = z.infer<typeof inviteCandidateSchema>;

export const inviteSkipReasonSchema = z.enum(['NOT_FRIEND', 'ALREADY_MEMBER', 'ALREADY_INVITED', 'BANNED', 'SPACE_FULL']);
export const inviteResultSchema = z.object({
  invited: z.array(z.string()),
  skipped: z.array(z.object({ userId: z.string(), reason: inviteSkipReasonSchema })),
});
export type InviteResult = z.infer<typeof inviteResultSchema>;

export const spaceInviteSchema = z.object({
  id: z.string(),
  space: z.object({ id: z.string(), name: z.string(), memberCount: z.number() }),
  inviter: personSchema,
  createdAt: z.string(),
});
export type SpaceInvite = z.infer<typeof spaceInviteSchema>;

export const inviteLinkSchema = z.object({
  id: z.string(),
  code: z.string(),
  expiresAt: z.string().nullable(),
  maxUses: z.number().nullable(),
  uses: z.number(),
  createdBy: z.object({ id: z.string(), fullName: z.string() }),
  createdAt: z.string(),
});
export type InviteLink = z.infer<typeof inviteLinkSchema>;
export type InviteLinkExpiry = '1d' | '7d' | 'never';

export const inviteLinkStatusSchema = z.enum(['VALID', 'EXPIRED', 'REVOKED', 'USED_UP', 'SPACE_CLOSED']);
export const inviteLinkPreviewSchema = z.object({
  code: z.string(),
  status: inviteLinkStatusSchema,
  space: z.object({ id: z.string(), name: z.string(), description: z.string(), memberCount: z.number() }),
  membership: z.enum(['NONE', 'MEMBER', 'BANNED']),
});
export type InviteLinkPreview = z.infer<typeof inviteLinkPreviewSchema>;

/** Đường dẫn đầy đủ để dán cho người khác. */
export function inviteUrl(code: string) {
  return `${window.location.origin}/join/${encodeURIComponent(code)}`;
}
