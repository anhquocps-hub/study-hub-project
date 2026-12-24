import { z } from 'zod';

const channelNameField = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]{2,32}$/, 'Tên kênh dài 2–32 ký tự, chỉ gồm chữ không dấu, số và dấu gạch ngang.')
  .regex(/[a-z0-9]/, 'Tên kênh cần có ít nhất một chữ cái hoặc chữ số.');
  
export const createChannelSchema = z.object({ name: channelNameField });

export const updateChannelSchema = z.object({
  name: channelNameField.optional(),
  position: z.number().int().min(0).max(999, 'Vị trí tối đa là 999.').optional(),
});

const spaceNameField = z
  .string({ error: 'Nhập tên nhóm.' })
  .trim()
  .min(3, 'Tên nhóm cần ít nhất 3 ký tự.')
  .max(80, 'Tên nhóm tối đa 80 ký tự.')
  .regex(/[\p{L}\p{N}]/u, 'Tên nhóm cần có ít nhất một chữ cái hoặc chữ số.');
const spaceDescriptionField = z.string().trim().max(1000, 'Mô tả tối đa 1000 ký tự.');

export const updateSpaceSchema = z.object({
  name: spaceNameField.optional(),
  description: spaceDescriptionField.optional(),
});

/** Tự tạo Space không cần bài tuyển. */
export const createSpaceSchema = z.object({
  name: spaceNameField,
  description: spaceDescriptionField.default(''),
});

export const SPACE_INVITE_BATCH = 20;

export const inviteToSpaceSchema = z.object({
  userIds: z
    .array(z.uuid('Người được mời không hợp lệ.'), { error: 'Chọn người để mời.' })
    .min(1, 'Chọn ít nhất một người để mời.')
    .max(SPACE_INVITE_BATCH, `Mỗi lần mời tối đa ${SPACE_INVITE_BATCH} người.`),
});

export const createInviteLinkSchema = z.object({
  /** Hạn dùng của link. */
  expiresIn: z.enum(['1d', '7d', 'never'], { error: 'Hạn dùng không hợp lệ.' }).default('7d'),
  /** Số lượt vào tối đa; null = không giới hạn. */
  maxUses: z.number().int().min(1, 'Số lượt tối thiểu là 1.').max(100, 'Số lượt tối đa là 100.').nullable().default(null),
});

export const spaceOverviewQuery = z.object({
  status: z.enum(['active', 'closed']).default('active'),
});

export const changeRoleSchema = z.object({ role: z.enum(['MODERATOR', 'MEMBER']) });

export type CreateChannelDto = z.output<typeof createChannelSchema>;
export type UpdateChannelDto = z.output<typeof updateChannelSchema>;
export type UpdateSpaceDto = z.output<typeof updateSpaceSchema>;
export type ChangeRoleDto = z.output<typeof changeRoleSchema>;
export type CreateSpaceDto = z.output<typeof createSpaceSchema>;
export type InviteToSpaceDto = z.output<typeof inviteToSpaceSchema>;
export type CreateInviteLinkDto = z.output<typeof createInviteLinkSchema>;