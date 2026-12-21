import { z } from 'zod';
import { pageSchema } from '../../../shared/lib/pagination';
import { invitationStatusSchema, joinRequestStatusSchema, recruitmentSchema } from './recruitment-schemas';

/** Người trong yêu cầu / lời mời: UserSummary kèm vài kỹ năng để chủ bài chọn người. */
export const personSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  universityName: z.string().nullable(),
  skills: z.array(z.string()).default([]),
});
export type Person = z.infer<typeof personSchema>;

/** openapi `JoinRequest`. */
export const joinRequestSchema = z.object({
  id: z.string(),
  postId: z.string(),
  recruitmentId: z.string(),
  /** Tên project / nhóm học (BE thêm ngoài openapi gốc). */
  title: z.string().default(''),
  user: personSchema,
  message: z.string(),
  status: joinRequestStatusSchema,
  createdAt: z.string(),
  decidedAt: z.string().nullable(),
});
export type JoinRequest = z.infer<typeof joinRequestSchema>;

/** openapi `Invitation`; `title` là tên project / nhóm học. */
export const invitationSchema = z.object({
  id: z.string(),
  postId: z.string(),
  recruitmentId: z.string(),
  title: z.string().default(''),
  inviter: personSchema,
  invitee: personSchema,
  message: z.string(),
  status: invitationStatusSchema,
  createdAt: z.string(),
  respondedAt: z.string().nullable(),
});
export type Invitation = z.infer<typeof invitationSchema>;

export const joinRequestPageSchema = pageSchema(joinRequestSchema);
export const invitationPageSchema = pageSchema(invitationSchema);

/** openapi `MembershipResult`: kết quả sau khi nhận một thành viên. */
export const membershipResultSchema = z.object({
  spaceId: z.string(),
  spaceCreated: z.boolean(),
  recruitment: recruitmentSchema,
  joinRequest: joinRequestSchema.optional(),
  invitation: invitationSchema.optional(),
});
export type MembershipResult = z.infer<typeof membershipResultSchema>;

export const JOIN_REQUEST_STATUS_LABELS = {
  PENDING: 'Đang chờ duyệt',
  ACCEPTED: 'Đã được nhận',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã hủy',
} as const;

export const INVITATION_STATUS_LABELS = {
  PENDING: 'Đang chờ',
  ACCEPTED: 'Đã chấp nhận',
  DECLINED: 'Đã từ chối',
  CANCELLED: 'Đã bị hủy',
} as const;

export const JOIN_MESSAGE_MAX = 500;
