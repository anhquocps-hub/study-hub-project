// Mock API gợi ý, dùng khi VITE_USE_MOCK_API=true. Cùng chữ ký hàm với suggestions-api.ts.
import { mockDb } from '../../../test/mock-db';
import type { SuggestedGroup, SuggestedGroupsResult } from '../model/suggestion-schemas';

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
