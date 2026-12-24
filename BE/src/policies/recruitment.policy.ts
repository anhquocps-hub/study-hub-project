import type { JoinRequestStatus, RecruitmentStatus, SpaceJoinSource } from '@prisma/client';

export function statusAfterMemberAdded(
  current: RecruitmentStatus,
  acceptedCount: number,
  maxMembers: number,
): RecruitmentStatus {
  if (current === 'CLOSED') return 'CLOSED';
  return acceptedCount >= maxMembers ? 'FULL' : 'RECRUITING';
}

export function canOwnerSetStatus(
  from: RecruitmentStatus,
  to: RecruitmentStatus,
  seats: { accepted: number; max: number },
): boolean {
  if (to === 'FULL' || from === to) return false;
  if (to === 'CLOSED') return true;
  return seats.accepted < seats.max; // to === 'RECRUITING'
}

export type JoinBlocker = 'OWNER' | 'NOT_RECRUITING' | 'ALREADY_PENDING' | 'REJECTED_BEFORE' | 'ALREADY_MEMBER';

export function joinRequestBlocker(input: {
  status: RecruitmentStatus;
  ownerId: string;
  userId: string;
  existing: JoinRequestStatus | null;
  isMember: boolean;
}): JoinBlocker | null {
  if (input.ownerId === input.userId) return 'OWNER';
  if (input.isMember || input.existing === 'ACCEPTED') return 'ALREADY_MEMBER';
  if (input.status !== 'RECRUITING') return 'NOT_RECRUITING';
  if (input.existing === 'PENDING') return 'ALREADY_PENDING';
  if (input.existing === 'REJECTED') return 'REJECTED_BEFORE';
  return null;
}

export const JOIN_BLOCKER_MESSAGES: Record<JoinBlocker, string> = {
  OWNER: 'Bạn là chủ bài đăng này.',
  NOT_RECRUITING: 'Bài đăng không còn tuyển thành viên.',
  ALREADY_PENDING: 'Bạn đã gửi yêu cầu, vui lòng chờ duyệt.',
  REJECTED_BEFORE: 'Yêu cầu trước của bạn đã bị từ chối.',
  ALREADY_MEMBER: 'Bạn đã là thành viên của nhóm.',
};

export function spaceNameFor(r: {
  project: { projectName: string } | null;
  studyGroup: { subjectName: string; classCode: string | null } | null;
}): string {
  if (r.project) return r.project.projectName;
  if (r.studyGroup?.classCode) return `${r.studyGroup.subjectName} · ${r.studyGroup.classCode}`;
  return `Nhóm học ${r.studyGroup?.subjectName ?? ''}`.trim();
}

/**
 * Thành viên chiếm một chỗ của bài tuyển: vào qua bài tuyển (xin vào / lời mời của bài), không phải owner.
 * Người vào qua lời mời Space hoặc link mời không tính chỗ (F08 mở rộng).
 */
export function takesSeat(m: { userId: string; joinedVia: SpaceJoinSource }, ownerId: string) {
  return m.userId !== ownerId && m.joinedVia === 'RECRUITMENT';
}
