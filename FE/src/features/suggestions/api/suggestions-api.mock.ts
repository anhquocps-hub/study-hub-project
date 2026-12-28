// Mock API gợi ý, dùng khi VITE_USE_MOCK_API=true. Cùng chữ ký hàm với suggestions-api.ts.
import { mockDb } from '../../../test/mock-db';
import type { SuggestedGroup, SuggestedGroupsResult, SuggestedMember, SuggestedMembersResult } from '../model/suggestion-schemas';

const GROUP = { spaceId: null, status: 'RECRUITING', isMember: false, university: 'HCMUTE' } as const;

const ITEMS: SuggestedGroup[] = [
  {
    group: { ...GROUP, id: 'r-on-thi-csdl', postId: 'post-on-thi-csdl', name: 'Cơ sở dữ liệu DB01', kind: 'STUDY', memberCount: 2, maxMembers: 4, subject: 'Cơ sở dữ liệu', lookingFor: [] },
    score: 100,
    fit: 'HIGH',
    reasons: [{ type: 'SUBJECT', name: 'Cơ sở dữ liệu' }, { type: 'UNIVERSITY', name: 'HCMUTE' }],
  },
  {
    group: { ...GROUP, id: 'r-expense-tracker', postId: 'post-expense-tracker', name: 'Expense Tracker', kind: 'PROJECT', memberCount: 1, maxMembers: 3, subject: null, lookingFor: ['Backend (.NET) ×2', 'UI Designer (Figma)'] },
    score: 65,
    fit: 'MEDIUM',
    reasons: [{ type: 'SKILLS', matched: ['React', 'PostgreSQL'], total: 4 }, { type: 'LEVEL' }, { type: 'UNIVERSITY', name: 'HCMUTE' }],
  },
];

export async function suggestedGroups(limit: number, signal?: AbortSignal): Promise<SuggestedGroupsResult> {
  await mockDb.delay(400);
  signal?.throwIfAborted();
  return { items: ITEMS.slice(0, limit), missing: [] };
}

const PERSON = { avatarUrl: null, university: 'HCMUTE', major: 'Công nghệ thông tin', cohort: 'K22', role: null, headline: null } as const;

const MEMBERS: SuggestedMember[] = [
  {
    person: { ...PERSON, id: 'u-khai', fullName: 'Đỗ Quang Khải', skills: ['React', 'Tailwind CSS', 'TypeScript'] },
    score: 100,
    fit: 'HIGH',
    reasons: [{ type: 'SKILLS', matched: ['React'], total: 1 }, { type: 'UNIVERSITY', name: 'HCMUTE' }],
    seekingProject: true,
  },
  {
    person: { ...PERSON, id: 'u-bao', fullName: 'Trần Quốc Bảo', skills: ['SQL', 'PostgreSQL', 'Node.js'] },
    score: 60,
    fit: 'MEDIUM',
    reasons: [{ type: 'SKILLS', matched: ['PostgreSQL'], total: 2 }, { type: 'UNIVERSITY', name: 'HCMUTE' }],
    seekingProject: false,
  },
];

export async function suggestedMembers(_postId: string, limit: number, signal?: AbortSignal): Promise<SuggestedMembersResult> {
  await mockDb.delay(400);
  signal?.throwIfAborted();
  return { items: MEMBERS.slice(0, limit) };
}
