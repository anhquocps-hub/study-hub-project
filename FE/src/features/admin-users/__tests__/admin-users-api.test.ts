import { afterEach, describe, expect, it, vi } from 'vitest';
import * as api from '../api/admin-users-api';

const BE_USER = {
  id: 'u1',
  email: 'an@student.hcmute.edu.vn',
  fullName: 'Nguyễn An',
  studentId: '21110001',
  role: 'USER',
  status: 'ACTIVE',
  profileCompleted: true,
  createdAt: '2025-01-02T03:04:05.000Z',
  university: { id: 'hcmute', name: 'HCMUTE' },
};

const ACTIVITY = {
  stats: { posts: 3, spaces: 1, reports: 2 },
  spaces: [{ id: 's1', name: 'Đồ án Web', role: 'OWNER', memberCount: 4, status: 'ACTIVE' }],
  recentPosts: [
    { id: 'p1', title: 'Hỏi về 3NF', excerpt: 'Nhóm mình…', createdAt: '2026-12-20T03:00:00.000Z', likeCount: 2, commentCount: 1, removed: true },
  ],
};

function stubFetch(body: unknown) {
  const fetchMock = vi.fn().mockImplementation(async () => new Response(JSON.stringify(body), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Trả body theo đường dẫn: /admin/users/:id/activity riêng, còn lại là `body`. */
function stubDetail(body: unknown) {
  const fetchMock = vi.fn().mockImplementation(async (input: string) => {
    const path = new URL(input).pathname;
    return new Response(JSON.stringify(path.endsWith('/activity') ? ACTIVITY : body), { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('admin users API thật', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('listUsers gửi đúng tham số, bỏ tham số rỗng và để trống trường mở rộng', async () => {
    const fetchMock = stubFetch({ items: [BE_USER], pagination: { page: 2, limit: 20, total: 21, totalPages: 2 } });
    const result = await api.listUsers({ page: 2, limit: 20, search: 'an', role: '', status: 'BANNED', universityId: 'uit' });

    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/users');
    expect(url.search).toBe('?page=2&limit=20&search=an&status=BANNED&universityId=uit');
    expect(result.items[0]).toMatchObject({ id: 'u1', trustScore: null, moderation: null, faculty: null });
    expect(result.pagination.totalPages).toBe(2);
  });

  it('getUserById lấy avatar, khóa và kỹ năng từ profile', async () => {
    stubDetail({
      ...BE_USER,
      profile: { avatarUrl: 'https://cdn/a.png', cohort: 'K21', skills: [{ name: 'React', level: 'ADVANCED' }] },
    });
    const detail = await api.getUserById('u1');
    expect(detail).toMatchObject({ avatarUrl: 'https://cdn/a.png', cohort: 'K21', skills: ['React'] });
    expect(detail.verification).toBeNull();
  });

  it('AC-F12-12 getUserById ghép hoạt động từ /admin/users/:id/activity', async () => {
    const fetchMock = stubDetail({ ...BE_USER, profile: null });
    const detail = await api.getUserById('u1');
    const paths = fetchMock.mock.calls.map(([url]) => new URL(url as string).pathname);
    expect(paths).toEqual(['/users/u1', '/admin/users/u1/activity']);
    expect(detail.stats).toEqual({ posts: 3, spaces: 1, reports: 2 });
    expect(detail.spaces).toEqual([{ id: 's1', name: 'Đồ án Web', role: 'Trưởng nhóm', members: 4, tag: 'Đang hoạt động' }]);
    expect(detail.recentPosts?.[0]).toMatchObject({ title: 'Hỏi về 3NF', at: '20/12/2026', likes: 2, comments: 1, status: 'Đã gỡ' });
  });

  it('getUserById không có profile thì các trường đó là null', async () => {
    stubDetail({ ...BE_USER, profile: null });
    const detail = await api.getUserById('u1');
    expect(detail).toMatchObject({ avatarUrl: null, cohort: null, skills: null });
  });

  it('AC-F12-04 getDirectoryStats đổi /admin/stats sang 5 ô thống kê', async () => {
    const fetchMock = stubFetch({
      users: { total: 40, active7d: 10, new7d: 3, banned: 2, admins: 1, reported: 4 },
      posts: { total: 85, new7d: 12, removed: 1 },
      communities: { total: 13, pending: 1 },
      spaces: { total: 13 },
      reports: { pending: 5, open: 6 },
      postsByDay: [],
    });
    const stats = await api.getDirectoryStats();
    expect(new URL(fetchMock.mock.calls[0][0] as string).pathname).toBe('/admin/stats');
    expect(stats).toEqual({
      total: { value: 40, delta: '+3 tuần này' },
      online: { value: 10, ratio: '25%' },
      warned: { value: 4 },
      banned: { value: 2, ratio: '5%' },
      staff: { value: 1 },
    });
  });

  it('AC-F12-14 updateUserStatus gửi kèm durationDays khi tạm khóa', async () => {
    const fetchMock = stubFetch({ id: 'u1', role: 'USER', status: 'BANNED', bannedUntil: '2026-12-30T10:00:00.000Z' });
    const updated = await api.updateUserStatus('u1', 'BANNED', 7);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ status: 'BANNED', durationDays: 7 });
    expect(updated.bannedUntil).toBe('2026-12-30T10:00:00.000Z');
  });

  it('updateUserStatus gửi PATCH tới /users/:id/status', async () => {
    const fetchMock = stubFetch({ id: 'u1', email: BE_USER.email, fullName: 'Nguyễn An', role: 'USER', status: 'BANNED' });
    const updated = await api.updateUserStatus('u1', 'BANNED');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new URL(url).pathname).toBe('/users/u1/status');
    expect(init.method).toBe('PATCH');
    expect(JSON.parse(init.body as string)).toEqual({ status: 'BANNED' });
    expect(updated).toEqual({ id: 'u1', role: 'USER', status: 'BANNED', bannedUntil: null });
  });
});
