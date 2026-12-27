import { z } from 'zod';

const nameField = z
  .string()
  .trim()
  .min(3, 'Tên cộng đồng cần ít nhất 3 ký tự.')
  .max(80, 'Tên cộng đồng tối đa 80 ký tự.')
  .regex(/[\p{L}\p{N}]/u, 'Tên cộng đồng cần có ít nhất một chữ cái hoặc chữ số.');
const descriptionField = z.string().trim().max(1000, 'Mô tả tối đa 1000 ký tự.');
const visibilityField = z.enum(['PUBLIC', 'SCHOOL_ONLY', 'PRIVATE']);
const avatarField = z.url({ protocol: /^https?$/, error: 'Ảnh đại diện phải là liên kết http:// hoặc https://.' });

export const createCommunitySchema = z
  .object({
    name: nameField,
    description: descriptionField.default(''),
    type: z.enum(['UNIVERSITY', 'SUBJECT', 'INTEREST']),
    visibility: visibilityField.default('PUBLIC'),
    universityId: z.string().trim().min(1).optional(),
    subjectCode: z.string().trim().max(20, 'Mã môn tối đa 20 ký tự.').optional(),
    avatarUrl: avatarField.optional(),
  })
  .superRefine((v, ctx) => {
    if (v.type !== 'INTEREST' && !v.universityId) {
      ctx.addIssue({ code: 'custom', path: ['universityId'], message: 'Vui lòng chọn trường.' });
    }
    if (v.visibility === 'SCHOOL_ONLY' && !v.universityId) {
      ctx.addIssue({ code: 'custom', path: ['visibility'], message: 'Cộng đồng nội bộ trường cần chọn trường.' });
    }
  });

export const updateCommunitySchema = z.object({
  name: nameField.optional(),
  description: descriptionField.optional(),
  visibility: visibilityField.optional(),
  avatarUrl: avatarField.nullable().optional(),
});

/** Gửi đúng một trong hai: { status: 'ACTIVE' } để duyệt, hoặc { role } để đổi vai trò. */
export const updateMemberSchema = z
  .object({ status: z.literal('ACTIVE').optional(), role: z.enum(['MODERATOR', 'MEMBER']).optional() })
  .refine((v) => Boolean(v.status) !== Boolean(v.role), 'Cần gửi đúng một trong hai: status hoặc role.');

/** F15: người nhận quyền chủ (dùng chung cho cộng đồng và Space). */
export const transferOwnershipSchema = z.object({ userId: z.uuid('Người nhận không hợp lệ.') });

export const listCommunitiesQuery = z.object({
  scope: z.enum(['joined', 'discover']).default('discover'),
  type: z.enum(['UNIVERSITY', 'SUBJECT', 'INTEREST']).optional(),
  q: z.string().trim().max(100).default(''),
});

export const listMembersQuery = z.object({
  /** BANNED chỉ chủ cộng đồng xem được. */
  status: z.enum(['ACTIVE', 'PENDING', 'BANNED']).default('ACTIVE'),
  limit: z.string().optional(),
  cursor: z.string().optional(),
  /** Tìm theo tên (gợi ý @ khi đăng bài trong cộng đồng). */
  q: z.string().trim().max(50).optional(),
});

export type CreateCommunityDto = z.output<typeof createCommunitySchema>;
export type UpdateCommunityDto = z.output<typeof updateCommunitySchema>;
export type UpdateMemberDto = z.output<typeof updateMemberSchema>;
export type ListCommunitiesQuery = z.output<typeof listCommunitiesQuery>;
export type ListMembersQuery = z.output<typeof listMembersQuery>;