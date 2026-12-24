import { afterEach, describe, expect, it, vi } from 'vitest';
import { search } from '../api/search-api';

afterEach(() => vi.unstubAllGlobals());

describe('search API thật', () => {
  it('gửi đủ mọi bộ lọc, kể cả bộ lọc tab đang mở không dùng (để BE đếm đúng các tab khác)', async () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ items: [], nextCursor: null, counts: { posts: 0, people: 0, communities: 0, groups: 0 } }), {
          status: 200,
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    // Tab Người không dùng "role" / "postType" nhưng vẫn phải gửi lên
    await search({ tab: 'people', q: 'react', filters: { role: 'BACKEND', postType: 'QUESTION', skill: 'React' } });

    const url = new URL(fetchMock.mock.calls[0][0] as string);
    expect(url.pathname).toBe('/search');
    expect(url.searchParams.get('tab')).toBe('people');
    expect(url.searchParams.get('role')).toBe('BACKEND');
    expect(url.searchParams.get('postType')).toBe('QUESTION');
    expect(url.searchParams.get('skill')).toBe('React');
  });
});
