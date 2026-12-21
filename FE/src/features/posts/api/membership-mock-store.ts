// Kho giả cho F07 (yêu cầu tham gia, lời mời, thành viên nhóm), lưu sessionStorage như posts-mock-store.
import { mockDb } from '../../../test/mock-db';
import type { Invitation, JoinRequest, Person } from '../model/membership-schemas';
import type { Post } from '../model/post-schemas';
import type { Recruitment } from '../model/recruitment-schemas';

const KEY = 'unispace-mock-membership';

export interface MembershipData {
  requests: JoinRequest[];
  invitations: Invitation[];
  /** Thành viên (không tính chủ bài) theo recruitmentId. */
  members: Record<string, string[]>;
  /** Space đã tạo theo recruitmentId. */
  spaces: Record<string, string>;
}

export const membershipStore = {
  load(): MembershipData {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (raw) return JSON.parse(raw) as MembershipData;
    } catch {
      // dữ liệu hỏng: làm lại từ đầu
    }
    return { requests: [], invitations: [], members: {}, spaces: {} };
  },
  save(data: MembershipData) {
    sessionStorage.setItem(KEY, JSON.stringify(data));
  },
};

/** Thông tin công khai của một người; không có tài khoản mock thì dùng thông tin tác giả bài. */
export function personOf(userId: string, fallback?: Post['author']): Person {
  const profile = mockDb.getAccount(userId)?.profile;
  if (!profile) {
    return {
      id: userId,
      fullName: fallback?.fullName ?? 'Người dùng',
      avatarUrl: fallback?.avatarUrl ?? null,
      universityName: fallback?.universityName ?? null,
      skills: [],
    };
  }
  const skills = (profile.skills as { name: string }[] | undefined) ?? [];
  return {
    id: userId,
    fullName: profile.fullName,
    avatarUrl: profile.avatarUrl,
    universityName: profile.university?.name ?? null,
    skills: skills.map((s) => s.name).slice(0, 8),
  };
}

/** Phần `viewer`, `spaceId`, `pendingRequestCount` của bài tuyển theo người đang xem (giống BE). */
export function recruitmentForViewer(post: Post, userId: string, data = membershipStore.load()): Recruitment | null {
  const r = post.recruitment;
  if (!r) return null;
  const isOwner = post.author.id === userId;
  const isMember = !isOwner && (data.members[r.id] ?? []).includes(userId);
  const request = data.requests.find((item) => item.recruitmentId === r.id && item.user.id === userId);
  const invitation = data.invitations.find((item) => item.recruitmentId === r.id && item.invitee.id === userId);
  const spaceId = data.spaces[r.id] ?? r.spaceId;
  return {
    ...r,
    spaceId: isOwner || isMember ? (spaceId ?? null) : null,
    viewer: {
      isOwner,
      isMember,
      joinRequestStatus: request?.status ?? null,
      invitationId: invitation?.id ?? null,
      invitationStatus: invitation?.status ?? null,
    },
    pendingRequestCount: isOwner
      ? data.requests.filter((item) => item.recruitmentId === r.id && item.status === 'PENDING').length
      : null,
  };
}
