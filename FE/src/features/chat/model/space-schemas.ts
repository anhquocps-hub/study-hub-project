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
