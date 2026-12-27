import { z } from 'zod';

/** Kiểu dữ liệu khu quản trị F12, khớp schema `Admin*` trong specs/api/openapi.yaml. */

const userSummarySchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  universityName: z.string().nullable(),
});
export type UserSummary = z.infer<typeof userSummarySchema>;

// ——— Báo cáo ———

export const REPORT_TARGET_TYPES = ['POST', 'COMMENT', 'USER', 'SPACE'] as const;
export const REPORT_REASONS = ['SPAM', 'HARASSMENT', 'INAPPROPRIATE', 'SCAM', 'OTHER'] as const;
export const REPORT_STATUSES = ['PENDING', 'REVIEWED', 'RESOLVED', 'REJECTED'] as const;
export const MODERATION_ACTIONS = ['NONE', 'REMOVE_CONTENT', 'BAN_USER', 'CLOSE_SPACE'] as const;

export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];
export type ReportReason = (typeof REPORT_REASONS)[number];
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export type ModerationAction = (typeof MODERATION_ACTIONS)[number];

export const TARGET_LABELS: Record<ReportTargetType, string> = {
  POST: 'Bài viết',
  COMMENT: 'Bình luận',
  USER: 'Người dùng',
  SPACE: 'Nhóm (Space)',
};

export const REASON_LABELS: Record<ReportReason, string> = {
  SPAM: 'Spam, quảng cáo',
  HARASSMENT: 'Quấy rối, xúc phạm',
  INAPPROPRIATE: 'Nội dung không phù hợp',
  SCAM: 'Lừa đảo',
  OTHER: 'Khác',
};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  PENDING: 'Chờ xử lý',
  REVIEWED: 'Đã xem',
  RESOLVED: 'Đã xử lý',
  REJECTED: 'Bác bỏ',
};

export const ACTION_LABELS: Record<ModerationAction, string> = {
  NONE: 'Không làm gì thêm',
  REMOVE_CONTENT: 'Gỡ nội dung',
  BAN_USER: 'Khóa tài khoản',
  CLOSE_SPACE: 'Đóng nhóm',
};

/** Với báo cáo hồ sơ (USER), "gỡ nội dung" là gỡ ảnh đại diện và ảnh bìa (BR-F12-20). */
export function actionLabel(action: ModerationAction, targetType: ReportTargetType): string {
  return targetType === 'USER' && action === 'REMOVE_CONTENT' ? 'Gỡ ảnh hồ sơ' : ACTION_LABELS[action];
}

export const adminReportSchema = z.object({
  id: z.string(),
  targetType: z.enum(REPORT_TARGET_TYPES),
  targetId: z.string(),
  reason: z.enum(REPORT_REASONS),
  description: z.string(),
  status: z.enum(REPORT_STATUSES),
  action: z.enum(MODERATION_ACTIONS).nullable(),
  resolutionNote: z.string().nullable(),
  reporter: userSummarySchema,
  handledBy: userSummarySchema.nullable(),
  handledAt: z.string().nullable(),
  createdAt: z.string(),
  target: z.object({
    exists: z.boolean(),
    removed: z.boolean(),
    label: z.string(),
    excerpt: z.string(),
    author: userSummarySchema.nullable(),
    link: z.string().nullable(),
  }),
  openReportsOnTarget: z.number(),
  allowedActions: z.array(z.enum(MODERATION_ACTIONS)),
});
export type AdminReport = z.infer<typeof adminReportSchema>;

export const reportCountsSchema = z.object({ PENDING: z.number(), REVIEWED: z.number(), RESOLVED: z.number(), REJECTED: z.number() });
export const adminReportPageSchema = z.object({
  items: z.array(adminReportSchema),
  nextCursor: z.string().nullable(),
  counts: reportCountsSchema,
});
export type AdminReportPage = z.infer<typeof adminReportPageSchema>;

/** `OPEN` = chờ xử lý + đã xem. */
export type ReportStatusFilter = 'OPEN' | ReportStatus | '';
export interface ReportQuery {
  status: ReportStatusFilter;
  targetType: ReportTargetType | '';
  cursor?: string;
}

// ——— Thống kê ———

export const adminStatsSchema = z.object({
  users: z.object({ total: z.number(), active7d: z.number(), new7d: z.number(), banned: z.number(), admins: z.number(), reported: z.number() }),
  posts: z.object({ total: z.number(), new7d: z.number(), removed: z.number() }),
  communities: z.object({ total: z.number(), pending: z.number() }),
  spaces: z.object({ total: z.number() }),
  reports: z.object({ pending: z.number(), open: z.number() }),
  postsByDay: z.array(z.object({ date: z.string(), count: z.number() })),
});
export type AdminStats = z.infer<typeof adminStatsSchema>;

// ——— Bài viết ———

export const POST_TYPE_LABELS = {
  GENERAL: 'Chia sẻ',
  QUESTION: 'Hỏi đáp',
  FIND_TEAMMATE: 'Tìm đồng đội',
  FIND_PROJECT: 'Tìm project',
  FIND_STUDY_GROUP: 'Tìm nhóm học',
} as const;
export type AdminPostType = keyof typeof POST_TYPE_LABELS;
const POST_TYPES = Object.keys(POST_TYPE_LABELS) as [AdminPostType, ...AdminPostType[]];

export const adminPostSchema = z.object({
  id: z.string(),
  type: z.enum(POST_TYPES),
  title: z.string().nullable(),
  content: z.string(),
  tags: z.array(z.string()),
  author: userSummarySchema,
  authorStatus: z.enum(['ACTIVE', 'BANNED']),
  community: z.object({ id: z.string(), name: z.string() }).nullable(),
  likeCount: z.number(),
  commentCount: z.number(),
  openReportCount: z.number(),
  createdAt: z.string(),
  removedAt: z.string().nullable(),
});
export type AdminPost = z.infer<typeof adminPostSchema>;
export const adminPostPageSchema = z.object({ items: z.array(adminPostSchema), nextCursor: z.string().nullable() });
export type AdminPostPage = z.infer<typeof adminPostPageSchema>;

export interface PostQuery {
  q: string;
  type: AdminPostType | '';
  status: 'VISIBLE' | 'REMOVED' | '';
  reported: boolean;
  cursor?: string;
}

// ——— Cộng đồng ———

export const COMMUNITY_STATUSES = ['PENDING_APPROVAL', 'ACTIVE', 'ARCHIVED', 'REJECTED'] as const;
export type CommunityStatus = (typeof COMMUNITY_STATUSES)[number];
export const COMMUNITY_STATUS_LABELS: Record<CommunityStatus, string> = {
  PENDING_APPROVAL: 'Chờ duyệt',
  ACTIVE: 'Đang hoạt động',
  ARCHIVED: 'Đã lưu trữ',
  REJECTED: 'Bị từ chối',
};

export const COMMUNITY_TYPE_LABELS = { UNIVERSITY: 'Trường', SUBJECT: 'Môn học', INTEREST: 'Sở thích' } as const;
export type CommunityType = keyof typeof COMMUNITY_TYPE_LABELS;
export const VISIBILITY_LABELS = { PUBLIC: 'Công khai', SCHOOL_ONLY: 'Nội bộ trường', PRIVATE: 'Riêng tư' } as const;
export type CommunityVisibility = keyof typeof VISIBILITY_LABELS;

export type CommunityAction = 'approve' | 'reject' | 'archive' | 'restore';

export const adminCommunitySchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  type: z.enum(['UNIVERSITY', 'SUBJECT', 'INTEREST']),
  visibility: z.enum(['PUBLIC', 'SCHOOL_ONLY', 'PRIVATE']),
  status: z.enum(COMMUNITY_STATUSES),
  university: z.object({ id: z.string(), name: z.string() }).nullable(),
  subjectCode: z.string().nullable(),
  memberCount: z.number(),
  postCount: z.number(),
  createdBy: userSummarySchema,
  /** Chủ hiện tại (F15); null nếu cộng đồng không còn chủ. */
  owner: userSummarySchema.nullable().default(null),
  createdAt: z.string(),
});
export type AdminCommunity = z.infer<typeof adminCommunitySchema>;

export const adminCommunityPageSchema = z.object({
  items: z.array(adminCommunitySchema),
  nextCursor: z.string().nullable(),
  counts: z.object({ ACTIVE: z.number(), PENDING_APPROVAL: z.number(), REJECTED: z.number(), ARCHIVED: z.number() }),
});
export type AdminCommunityPage = z.infer<typeof adminCommunityPageSchema>;

/** Người chọn làm chủ mới: thành viên ACTIVE, GET /communities/:id/members. */
export const ownerCandidateSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  role: z.enum(['OWNER', 'MODERATOR', 'MEMBER']),
});
export type OwnerCandidate = z.infer<typeof ownerCandidateSchema>;
export const ownerCandidatePageSchema = z.object({ items: z.array(ownerCandidateSchema), nextCursor: z.string().nullable() });
export type OwnerCandidatePage = z.infer<typeof ownerCandidatePageSchema>;

export interface CommunityQuery {
  q: string;
  type: CommunityType | '';
  status: CommunityStatus | '';
  cursor?: string;
}

/** Dữ liệu form tạo / sửa cộng đồng (gọi API F03). Sửa thì chỉ gửi tên, mô tả, phạm vi. */
export interface CommunityInput {
  name: string;
  description: string;
  type: CommunityType;
  visibility: CommunityVisibility;
  universityId: string;
  subjectCode: string;
}

// ——— Hoạt động người dùng ———

export const adminUserActivitySchema = z.object({
  stats: z.object({ posts: z.number(), spaces: z.number(), reports: z.number() }),
  spaces: z.array(
    z.object({ id: z.string(), name: z.string(), role: z.enum(['OWNER', 'MODERATOR', 'MEMBER']), memberCount: z.number(), status: z.enum(['ACTIVE', 'CLOSED']) }),
  ),
  recentPosts: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      excerpt: z.string(),
      createdAt: z.string(),
      likeCount: z.number(),
      commentCount: z.number(),
      removed: z.boolean(),
    }),
  ),
});
export type AdminUserActivity = z.infer<typeof adminUserActivitySchema>;
