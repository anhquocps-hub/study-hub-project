import type { CommunityStatus, CommunityVisibility, MembershipStatus } from '@prisma/client';

export type JoinBlocker = 'BANNED' | 'OTHER_SCHOOL';

export function communityJoinBlocker(
  community: { visibility: CommunityVisibility; universityId: string | null },
  viewer: { universityId: string | null; status: MembershipStatus | null },
): JoinBlocker | null {
  if (viewer.status === 'BANNED') return 'BANNED';
  if (community.visibility !== 'SCHOOL_ONLY') return null;
  const sameSchool = viewer.universityId !== null && viewer.universityId === community.universityId;
  return sameSchool ? null : 'OTHER_SCHOOL';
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
