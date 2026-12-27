/** Mock F12 khu quản trị: cùng tên hàm và kiểu trả về với admin-api.ts, dữ liệu ở src/test/mock-moderation.ts. */
import { ApiError } from '../../../services/http-client';
import { mockDb } from '../../../test/mock-db';
import { MOCK_PEOPLE, mockModeration } from '../../../test/mock-moderation';
import type {
  AdminCommunity,
  AdminCommunityPage,
  AdminPost,
  AdminPostPage,
  AdminReport,
  AdminReportPage,
  AdminStats,
  AdminUserActivity,
  CommunityAction,
  CommunityInput,
  CommunityQuery,
  CommunityStatus,
  ModerationAction,
  OwnerCandidatePage,
  PostQuery,
  ReportQuery,
} from '../model/admin-schemas';

const PAGE = 20;

function page<T>(items: T[], cursor?: string) {
  const start = cursor ? Number(cursor) : 0;
  const slice = items.slice(start, start + PAGE);
  return { items: slice, nextCursor: start + PAGE < items.length ? String(start + PAGE) : null };
}

const withCount = (r: AdminReport): AdminReport => ({ ...r, openReportsOnTarget: mockModeration.openOn(r.targetType, r.targetId) });

export async function getStats(signal?: AbortSignal): Promise<AdminStats> {
  void signal;
  await mockDb.delay(200);
  const accounts = mockDb.listAccounts();
  const posts = mockModeration.posts;
  return {
    users: {
      total: accounts.length,
      active7d: Math.ceil(accounts.length / 2),
      new7d: 2,
      banned: accounts.filter((a) => a.status === 'BANNED').length,
      admins: accounts.filter((a) => a.role === 'ADMIN').length,
      reported: 1,
    },
    posts: { total: posts.filter((p) => !p.removedAt).length, new7d: posts.length, removed: posts.filter((p) => p.removedAt).length },
    communities: {
      total: mockModeration.communities.filter((c) => c.status === 'ACTIVE').length,
      pending: mockModeration.communities.filter((c) => c.status === 'PENDING_APPROVAL').length,
    },
    spaces: { total: 3 },
    reports: {
      pending: mockModeration.reports.filter((r) => r.status === 'PENDING').length,
      open: mockModeration.reports.filter(mockModeration.isOpen).length,
    },
    postsByDay: Array.from({ length: 7 }, (_, i) => ({
      date: new Date(Date.now() - (6 - i) * 86_400_000).toISOString().slice(0, 10),
      count: [2, 5, 3, 0, 4, 6, 1][i]!,
    })),
  };
}

export async function listReports(query: ReportQuery, signal?: AbortSignal): Promise<AdminReportPage> {
  void signal;
  await mockDb.delay(200);
  const byType = mockModeration.reports.filter((r) => !query.targetType || r.targetType === query.targetType);
  const matched = byType
    .filter((r) => !query.status || (query.status === 'OPEN' ? mockModeration.isOpen(r) : r.status === query.status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const counts = { PENDING: 0, REVIEWED: 0, RESOLVED: 0, REJECTED: 0 };
  for (const r of byType) counts[r.status]++;
  const result = page(matched.map(withCount), query.cursor);
  return { ...result, counts };
}

function findReport(id: string) {
  const r = mockModeration.reports.find((x) => x.id === id);
  if (!r) throw new ApiError(404, 'Không tìm thấy báo cáo.');
  return r;
}

function requireOpen(r: AdminReport) {
  if (!mockModeration.isOpen(r)) throw new ApiError(409, 'Báo cáo này đã được xử lý.');
}

const handled = () => ({ handledBy: MOCK_PEOPLE.admin, handledAt: new Date().toISOString() });

export async function reviewReport(id: string): Promise<AdminReport> {
  await mockDb.delay(200);
  const r = findReport(id);
  if (r.status !== 'PENDING') throw new ApiError(409, 'Không thể chuyển báo cáo sang trạng thái này.');
  Object.assign(r, { status: 'REVIEWED' }, handled());
  return withCount(r);
}

export async function resolveReport(id: string, action: ModerationAction, note: string): Promise<AdminReport> {
  await mockDb.delay(200);
  const r = findReport(id);
  requireOpen(r);
  if (!r.allowedActions.includes(action)) throw new ApiError(400, 'Hành động này không áp dụng cho loại nội dung bị báo cáo.');
  if (action === 'REMOVE_CONTENT' && r.targetType === 'USER') {
    const profile = mockDb.getProfile(r.targetId);
    if (profile) mockDb.saveProfile({ ...profile, avatarUrl: null, coverUrl: null });
  } else if (action === 'REMOVE_CONTENT') {
    const post = mockModeration.posts.find((p) => p.id === r.targetId);
    if (post && !post.removedAt) post.removedAt = new Date().toISOString();
  }
  for (const other of mockModeration.reports) {
    if (other.targetType !== r.targetType || other.targetId !== r.targetId || !mockModeration.isOpen(other)) continue;
    Object.assign(other, { status: 'RESOLVED', action, resolutionNote: note || null }, handled());
    // Gỡ ảnh hồ sơ không làm mất hồ sơ: đối tượng vẫn còn.
    const removesTarget = action !== 'NONE' && !(r.targetType === 'USER' && action === 'REMOVE_CONTENT');
    if (removesTarget) other.target = { ...other.target, removed: true };
  }
  return withCount(r);
}

export async function rejectReport(id: string, note: string): Promise<AdminReport> {
  await mockDb.delay(200);
  const r = findReport(id);
  requireOpen(r);
  Object.assign(r, { status: 'REJECTED', action: null, resolutionNote: note || null }, handled());
  return withCount(r);
}

const withReports = (p: AdminPost): AdminPost => ({ ...p, openReportCount: mockModeration.openOn('POST', p.id) });

export async function listPosts(query: PostQuery, signal?: AbortSignal): Promise<AdminPostPage> {
  void signal;
  await mockDb.delay(200);
  const keyword = query.q.trim().toLowerCase();
  const matched = mockModeration.posts
    .map(withReports)
    .filter((p) => !query.type || p.type === query.type)
    .filter((p) => !query.status || (query.status === 'REMOVED') === Boolean(p.removedAt))
    .filter((p) => !query.reported || p.openReportCount > 0)
    .filter((p) => !keyword || `${p.title ?? ''} ${p.content} ${p.author.fullName}`.toLowerCase().includes(keyword))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return page(matched, query.cursor);
}

export async function setPostRemoved(id: string, removed: boolean): Promise<AdminPost> {
  await mockDb.delay(200);
  const post = mockModeration.posts.find((p) => p.id === id);
  if (!post) throw new ApiError(404, 'Không tìm thấy bài viết.');
  if (removed === Boolean(post.removedAt)) throw new ApiError(409, removed ? 'Bài viết này đã bị gỡ.' : 'Bài viết này đang hiển thị.');
  post.removedAt = removed ? new Date().toISOString() : null;
  return withReports(post);
}

export async function listCommunities(query: CommunityQuery, signal?: AbortSignal): Promise<AdminCommunityPage> {
  void signal;
  await mockDb.delay(200);
  const keyword = query.q.trim().toLowerCase();
  const filtered = mockModeration.communities
    .filter((c) => !query.type || c.type === query.type)
    .filter((c) => !keyword || `${c.name} ${c.subjectCode ?? ''}`.toLowerCase().includes(keyword));
  const counts = { ACTIVE: 0, PENDING_APPROVAL: 0, REJECTED: 0, ARCHIVED: 0 };
  for (const c of filtered) counts[c.status]++;
  const matched = filtered.filter((c) => !query.status || c.status === query.status).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return { ...page(matched, query.cursor), counts };
}

const TRANSITIONS: Record<CommunityAction, [CommunityStatus, CommunityStatus]> = {
  approve: ['PENDING_APPROVAL', 'ACTIVE'],
  reject: ['PENDING_APPROVAL', 'REJECTED'],
  archive: ['ACTIVE', 'ARCHIVED'],
  restore: ['ARCHIVED', 'ACTIVE'],
};

export async function changeCommunityStatus(id: string, action: CommunityAction): Promise<AdminCommunity> {
  await mockDb.delay(200);
  const c = mockModeration.communities.find((x) => x.id === id);
  if (!c) throw new ApiError(404, 'Không tìm thấy cộng đồng.');
  const [from, to] = TRANSITIONS[action];
  if (c.status !== from) throw new ApiError(409, 'Không thể đổi cộng đồng ở trạng thái hiện tại.');
  c.status = to;
  return { ...c };
}

export async function createCommunity(input: CommunityInput): Promise<void> {
  await mockDb.delay(200);
  mockModeration.communities.unshift({
    id: `cm-${Date.now()}`,
    name: input.name,
    description: input.description,
    type: input.type,
    visibility: input.visibility,
    status: 'ACTIVE',
    university: input.universityId ? { id: input.universityId, name: input.universityId.toUpperCase() } : null,
    subjectCode: input.subjectCode || null,
    memberCount: 1,
    postCount: 0,
    createdBy: MOCK_PEOPLE.admin,
    owner: MOCK_PEOPLE.admin,
    createdAt: new Date().toISOString(),
  });
}

export async function updateCommunity(id: string, input: Pick<CommunityInput, 'name' | 'description' | 'visibility'>): Promise<void> {
  await mockDb.delay(200);
  const c = mockModeration.communities.find((x) => x.id === id);
  if (!c) throw new ApiError(404, 'Không tìm thấy cộng đồng.');
  Object.assign(c, input);
}

export async function listOwnerCandidates(id: string, q: string, cursor?: string, signal?: AbortSignal): Promise<OwnerCandidatePage> {
  void signal;
  await mockDb.delay(200);
  const c = mockModeration.communities.find((x) => x.id === id);
  if (!c) throw new ApiError(404, 'Không tìm thấy cộng đồng.');
  const people = [MOCK_PEOPLE.admin, MOCK_PEOPLE.minh, MOCK_PEOPLE.lan, MOCK_PEOPLE.khoa]
    .filter((p) => p.fullName.toLowerCase().includes(q.trim().toLowerCase()))
    .map((p) => ({ id: p.id, fullName: p.fullName, avatarUrl: p.avatarUrl, role: p.id === c.owner?.id ? ('OWNER' as const) : ('MEMBER' as const) }));
  return page(people, cursor);
}

export async function transferOwnership(id: string, userId: string): Promise<void> {
  await mockDb.delay(200);
  const c = mockModeration.communities.find((x) => x.id === id);
  const person = Object.values(MOCK_PEOPLE).find((p) => p.id === userId);
  if (!c || !person) throw new ApiError(404, 'Không tìm thấy cộng đồng.');
  if (c.owner?.id === userId) throw new ApiError(400, 'Người này đang là chủ nhóm.', {}, { code: 'ALREADY_OWNER' });
  c.owner = person;
}

export async function getUserActivity(userId: string, signal?: AbortSignal): Promise<AdminUserActivity> {
  void signal;
  await mockDb.delay(200);
  const posts = mockModeration.posts.filter((p) => p.author.id === userId);
  return {
    stats: {
      posts: posts.filter((p) => !p.removedAt).length,
      spaces: 0,
      reports: mockModeration.reports.filter((r) => mockModeration.isOpen(r) && r.target.author?.id === userId).length,
    },
    spaces: [],
    recentPosts: posts.slice(0, 5).map((p) => ({
      id: p.id,
      title: p.title ?? p.content.slice(0, 60),
      excerpt: p.content,
      createdAt: p.createdAt,
      likeCount: p.likeCount,
      commentCount: p.commentCount,
      removed: Boolean(p.removedAt),
    })),
  };
}
