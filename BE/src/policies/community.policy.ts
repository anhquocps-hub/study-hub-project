import type { CommunityStatus, CommunityType, CommunityVisibility, MembershipStatus, Role } from '@prisma/client';

export type JoinBlocker = 'BANNED' | 'OTHER_SCHOOL' | 'NOT_VERIFIED';

/** Trường của người xem: trường đang chọn và đã xác minh trường đó chưa (F14). */
export interface ViewerSchool {
  universityId: string | null;
  schoolVerified: boolean;
  /** Admin không cần xác minh trường để vào cộng đồng nội bộ. */
  isAdmin?: boolean;
}

/**
 * BR-F03-03 + BR-F14-05: cộng đồng nội bộ trường chỉ nhận người đã xác minh đúng trường đó.
 * Thành viên đã vào từ trước vẫn giữ nguyên; quy tắc chỉ áp dụng cho lượt tham gia mới.
 */
export function communityJoinBlocker(
  community: { visibility: CommunityVisibility; universityId: string | null },
  viewer: ViewerSchool & { status: MembershipStatus | null },
): JoinBlocker | null {
  if (viewer.status === 'BANNED') return 'BANNED';
  if (community.visibility !== 'SCHOOL_ONLY' || viewer.isAdmin) return null;
  const sameSchool = viewer.universityId !== null && viewer.universityId === community.universityId;
  if (!sameSchool) return 'OTHER_SCHOOL';
  return viewer.schoolVerified ? null : 'NOT_VERIFIED';
}

export type CreateBlocker = 'UNIVERSITY_ADMIN_ONLY' | 'NOT_VERIFIED';

/**
 * BR-F14-06: cộng đồng chung của trường (loại UNIVERSITY) chỉ admin tạo.
 * Người dùng tạo cộng đồng gắn trường (môn học, hoặc sở thích có chọn trường) thì phải đã xác minh trường đó,
 * và cộng đồng chờ admin duyệt. Cộng đồng không gắn trường thì mở ngay.
 */
export function communityCreateRule(
  dto: { type: CommunityType; universityId?: string | null },
  actor: { role: Role; universityId: string | null; schoolVerified: boolean },
): { blocker: CreateBlocker } | { status: CommunityStatus } {
  if (actor.role === 'ADMIN') return { status: 'ACTIVE' };
  if (dto.type === 'UNIVERSITY') return { blocker: 'UNIVERSITY_ADMIN_ONLY' };
  if (!dto.universityId) return { status: 'ACTIVE' };
  const verifiedHere = actor.schoolVerified && actor.universityId === dto.universityId;
  return verifiedHere ? { status: 'PENDING_APPROVAL' } : { blocker: 'NOT_VERIFIED' };
}

export function membershipOf(status: MembershipStatus | null): 'NONE' | 'PENDING' | 'MEMBER' {
  if (status === 'ACTIVE') return 'MEMBER';
  if (status === 'PENDING') return 'PENDING';
  return 'NONE';
}

export function canReadChat(community: {
  visibility: CommunityVisibility;
  membership: 'NONE' | 'PENDING' | 'MEMBER';
  canJoin: boolean;
}): boolean {
  if (community.membership === 'MEMBER') return true;
  return community.visibility !== 'PRIVATE' && community.canJoin;
}
export type CommunityAdminAction = 'approve' | 'reject' | 'archive' | 'restore';

const ADMIN_STATUS_CHANGE: Record<CommunityAdminAction, { from: CommunityStatus; to: CommunityStatus }> = {
  approve: { from: 'PENDING_APPROVAL', to: 'ACTIVE' },
  reject: { from: 'PENDING_APPROVAL', to: 'REJECTED' },
  archive: { from: 'ACTIVE', to: 'ARCHIVED' },
  restore: { from: 'ARCHIVED', to: 'ACTIVE' },
};

/** BR-F12-11: trạng thái mới sau thao tác của admin; null nếu không được làm ở trạng thái hiện tại. */
export function communityStatusAfter(action: CommunityAdminAction, current: CommunityStatus): CommunityStatus | null {
  const change = ADMIN_STATUS_CHANGE[action];
  return change.from === current ? change.to : null;
}
