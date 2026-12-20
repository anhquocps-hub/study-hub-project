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

export const updateSpaceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, 'Tên nhóm cần ít nhất 3 ký tự.')
    .max(80, 'Tên nhóm tối đa 80 ký tự.')
    .regex(/[\p{L}\p{N}]/u, 'Tên nhóm cần có ít nhất một chữ cái hoặc chữ số.')
    .optional(),
  description: z.string().trim().max(1000, 'Mô tả tối đa 1000 ký tự.').optional(),
});

export const changeRoleSchema = z.object({ role: z.enum(['MODERATOR', 'MEMBER']) });

export type CreateChannelDto = z.output<typeof createChannelSchema>;
export type UpdateChannelDto = z.output<typeof updateChannelSchema>;
export type UpdateSpaceDto = z.output<typeof updateSpaceSchema>;
export type ChangeRoleDto = z.output<typeof changeRoleSchema>;