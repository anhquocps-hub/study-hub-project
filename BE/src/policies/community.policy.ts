import type { CommunityVisibility, MembershipStatus } from '@prisma/client';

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