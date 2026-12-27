import { z } from 'zod';

/** Loại cộng đồng theo PRD mục 11. */
export const communityTypeSchema = z.enum(['UNIVERSITY', 'SUBJECT', 'INTEREST']);
export type CommunityType = z.infer<typeof communityTypeSchema>;

/** Phạm vi theo PRD mục 11: ai được xem và tham gia. */
export const visibilitySchema = z.enum(['PUBLIC', 'SCHOOL_ONLY', 'PRIVATE']);
export type Visibility = z.infer<typeof visibilitySchema>;

/** Quan hệ của người đang xem với cộng đồng. PENDING = đã gửi yêu cầu, chờ duyệt (Private). */
export const membershipSchema = z.enum(['NONE', 'PENDING', 'MEMBER']);
export type Membership = z.infer<typeof membershipSchema>;

/** Vai trò trong cộng đồng (ma trận quyền giống nhóm: BE policies/group.policy.ts). */
export const communityRoleSchema = z.enum(['OWNER', 'MODERATOR', 'MEMBER']);
export type CommunityRole = z.infer<typeof communityRoleSchema>;

export const communitySchema = z.object({
  id: z.string(),
  name: z.string(),
  type: communityTypeSchema,
  visibility: visibilitySchema,
  /** Trường của cộng đồng; null với cộng đồng sở thích không gắn trường. */
  university: z.object({ id: z.string(), shortName: z.string() }).nullable(),
  /** Mã học phần, chỉ có ở cộng đồng môn học. */
  subjectCode: z.string().nullable(),
  description: z.string(),
  memberCount: z.number(),
  /** Số bài trong cộng đồng (người ngoài cũng thấy, dù không xem được nội dung). */
  postCount: z.number().default(0),
  membership: membershipSchema,
  /** BE tính sẵn theo trường trong hồ sơ: false khi SCHOOL_ONLY mà khác trường. */
  canJoin: z.boolean(),
  /** Lý do không tham gia được (F14): NOT_VERIFIED = cùng trường nhưng chưa xác minh trường. */
  joinBlocker: z.enum(['BANNED', 'OTHER_SCHOOL', 'NOT_VERIFIED']).nullable().default(null),
  /** Có khi vừa tạo: PENDING_APPROVAL = cộng đồng trường đang chờ Admin duyệt. */
  status: z.enum(['ACTIVE', 'PENDING_APPROVAL', 'REJECTED', 'ARCHIVED']).optional(),
  /** Vai trò của người xem khi đã là thành viên; null nếu chưa tham gia. */
  myRole: communityRoleSchema.nullable().default(null),
  /** Số yêu cầu đang chờ duyệt (chỉ người duyệt được nhận số thật). */
  pendingCount: z.number().default(0),
});
export type Community = z.infer<typeof communitySchema>;

export const communityListSchema = z.array(communitySchema);

export const TYPE_LABELS: Record<CommunityType, string> = {
  UNIVERSITY: 'Trường',
  SUBJECT: 'Môn học',
  INTEREST: 'Sở thích',
};

export const VISIBILITY_LABELS: Record<Visibility, string> = {
  PUBLIC: 'Công khai',
  SCHOOL_ONLY: 'Nội bộ trường',
  PRIVATE: 'Riêng tư',
};

/** Dữ liệu form tạo cộng đồng (POST /communities). */
export interface CreateCommunityInput {
  name: string;
  type: CommunityType;
  visibility: Visibility;
  universityId: string;
  subjectCode: string;
  description: string;
}

/** Người chưa tham gia có được xem nội dung không (giống nhóm Facebook). */
export function canPreview(community: Community) {
  if (community.membership === 'MEMBER') return true;
  // Giống BE canReadChat: người bị chặn không xem trước được, kể cả cộng đồng công khai.
  if (community.joinBlocker === 'BANNED') return false;
  if (community.visibility === 'PUBLIC') return true;
  return community.visibility === 'SCHOOL_ONLY' && community.canJoin;
}

/** Bỏ dấu tiếng Việt để tìm "co so du lieu" vẫn ra "Cơ sở dữ liệu". */
export function normalizeSearch(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/gi, 'd').toLowerCase();
}

/** Thành viên cộng đồng, dùng cho gợi ý @ khi đăng bài trong cộng đồng. */
export const communityMemberSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
});
export type CommunityMember = z.infer<typeof communityMemberSchema>;

/** Một dòng trong tab Thành viên: thành viên đang hoạt động, người đang xin vào, hoặc người bị chặn. */
export const memberRowSchema = communityMemberSchema.extend({
  role: communityRoleSchema,
  /** F14: đã xác minh trường, hiện huy hiệu cạnh tên. */
  schoolVerified: z.boolean().default(false),
  status: z.enum(['ACTIVE', 'PENDING', 'BANNED']),
  joinedAt: z.string(),
});
export type MemberRow = z.infer<typeof memberRowSchema>;

export const memberPageSchema = z.object({ items: z.array(memberRowSchema), nextCursor: z.string().nullable() });
export type MemberPage = z.infer<typeof memberPageSchema>;

/** POST /communities/:id/transfer-ownership (F15): vai trò mới của những người vừa đổi. */
export const roleChangesSchema = z.object({ members: z.array(z.object({ id: z.string(), role: communityRoleSchema })) });
export type RoleChanges = z.infer<typeof roleChangesSchema>;

/** Dữ liệu form cài đặt cộng đồng (PATCH /communities/:id). */
export interface CommunitySettingsInput {
  name: string;
  description: string;
  visibility: Visibility;
}

export const ROLE_LABELS: Record<CommunityRole, string> = {
  OWNER: 'Chủ cộng đồng',
  MODERATOR: 'Điều hành viên',
  MEMBER: 'Thành viên',
};

const RANK: Record<CommunityRole, number> = { OWNER: 3, MODERATOR: 2, MEMBER: 1 };

/** Giống BE: duyệt / mời ra cần chủ hoặc điều hành viên; đổi vai trò và chặn chỉ chủ; chỉ tác động người cấp thấp hơn. */
export const communityPermissions = {
  canApprove: (role: CommunityRole | null) => role === 'OWNER' || role === 'MODERATOR',
  canChangeRole: (role: CommunityRole | null) => role === 'OWNER',
  canEditSettings: (role: CommunityRole | null) => role === 'OWNER',
  canTransfer: (role: CommunityRole | null) => role === 'OWNER',
  canBan: (role: CommunityRole | null) => role === 'OWNER',
  canManage: (role: CommunityRole | null, target: CommunityRole) => role !== null && RANK[role] > RANK[target],
};
