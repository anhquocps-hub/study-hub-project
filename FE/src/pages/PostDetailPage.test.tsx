import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
import { SUGGESTED_MEMBERS_ID } from '../features/posts';
import { suggestionsApi } from '../features/suggestions/api';
import { mockDb } from '../test/mock-db';
import { PostDetailPage } from './PostDetailPage';

function LocationProbe() {
  return <output data-testid="location">{useLocation().pathname}</output>;
}

function renderAt(path: InitialEntry) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<p>Trang bảng tin</p>} />
          <Route path="/posts/:postId" element={<PostDetailPage />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AuthProvider>,
  );
  return { user: userEvent.setup() };
}

describe('PostDetailPage', () => {
  afterEach(() => vi.restoreAllMocks());
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-demo');
  });

  it('hiện bài viết và mở sẵn phần bình luận', async () => {
    renderAt('/posts/post-on-thi-csdl');
    expect(await screen.findByRole('heading', { name: /ôn thi Giữa kỳ môn Cơ sở dữ liệu/ })).toBeInTheDocument();
    expect(await screen.findByText(/Cho mình 1 slot với/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Viết bình luận' })).toBeInTheDocument();
  });

  it('bình luận mới làm tăng số bình luận trên bài', async () => {
    const { user } = renderAt('/posts/post-hoi-docker');
    await screen.findByText(/Đổi port bên trái/);
    const article = screen.getByRole('article', { name: /port is already allocated/ });
    expect(within(article).getByRole('button', { name: /Bình luận \(1\)/ })).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Viết bình luận' }), 'Cảm ơn bạn, mình làm được rồi');
    await user.click(screen.getByRole('button', { name: 'Gửi bình luận' }));

    expect(await within(article).findByRole('button', { name: /Bình luận \(2\)/ })).toBeInTheDocument();
  });

  it('AC-F11b-06: mở từ thông báo — tô sáng đúng bình luận; phản hồi thì tự mở luồng', async () => {
    const api = await import('../features/posts/api/comments-api.mock');
    const root = await api.createComment('post-hoi-docker', { content: 'Bình luận gốc cần tìm', parentId: null });
    // Đẩy bình luận gốc ra khỏi trang đầu (mỗi trang 5)
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 1000 });
    for (let i = 0; i < 7; i++) {
      vi.setSystemTime(Date.now() + 1000);
      await api.createComment('post-hoi-docker', { content: `Bình luận mới hơn ${i}`, parentId: null });
    }
    const reply = await api.createComment('post-hoi-docker', { content: 'Phản hồi cần tìm', parentId: root.id });
    vi.useRealTimers();

    renderAt(`/posts/post-hoi-docker#comment-${reply.id}`);
    const text = await screen.findByText('Phản hồi cần tìm');
    const article = text.closest('article');
    await waitFor(() => expect(article).toHaveAttribute('data-highlighted'));
    expect(article).toHaveFocus();
    expect(screen.getByText('Bình luận gốc cần tìm').closest('article')).not.toHaveAttribute('data-highlighted');
    await waitFor(() => expect(article).not.toHaveAttribute('data-highlighted'), { timeout: 3000 });
  });

  it('AC-F11b-06: bình luận hoặc bài đã bị xóa → "Nội dung không còn nữa", không lỗi', async () => {
    renderAt('/posts/post-hoi-docker#comment-da-xoa');
    expect(await screen.findByText(/Nội dung không còn nữa/)).toBeInTheDocument();
    expect(await screen.findByText(/Đổi port bên trái/)).toBeInTheDocument();
    cleanup();

    renderAt({ pathname: '/posts/khong-ton-tai', state: { fromNotification: true } });
    expect(await screen.findByRole('heading', { name: 'Nội dung không còn nữa' })).toBeInTheDocument();
  });

  it('bài không tồn tại thì báo 404 và có đường về bảng tin', async () => {
    renderAt('/posts/khong-ton-tai');
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy bài viết' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về bảng tin' })).toHaveAttribute('href', '/');
  });

  it('xóa bài của mình thì quay về bảng tin', async () => {
    const created = await (await import('../features/posts/api/posts-api.mock')).createPost({
      type: 'GENERAL',
      content: 'Bài viết của demo để thử xóa',
      tags: [],
      attachmentIds: [],
      mentionIds: [],
    });
    const { user } = renderAt(`/posts/${created.id}`);
    await screen.findByText('Bài viết của demo để thử xóa');

    const more = screen.getByRole('button', { name: 'Tùy chọn bài viết' });
    await user.click(more);
    await user.click(screen.getByRole('menuitem', { name: 'Xóa bài viết' }));
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(more).toHaveFocus(); // đóng hộp thoại thì focus về lại nút ⋯

    await user.click(more);
    await user.click(screen.getByRole('menuitem', { name: 'Xóa bài viết' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Xóa bài viết' }));

    expect(await screen.findByText('Trang bảng tin')).toBeInTheDocument();
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/$/);
  });

  describe('F16 — Đồng đội phù hợp', () => {
    const recruit = async () =>
      (await import('../features/posts/api/posts-api.mock')).createPost({
        type: 'FIND_TEAMMATE',
        content: 'Tìm Frontend cho nhóm mình',
        tags: [],
        attachmentIds: [],
        mentionIds: [],
        project: { projectName: 'Web bán sách', techStack: ['React'], roles: [{ role: 'Frontend', count: 2 }], levels: [], duration: null },
      });

    it('chủ bài thấy người phù hợp kèm lý do; mời xong thẻ chuyển "Đã mời"', async () => {
      const post = await recruit();
      const { user } = renderAt(`/posts/${post.id}`);
      const section = await screen.findByRole('region', { name: 'Đồng đội phù hợp' });
      expect(await within(section).findByRole('link', { name: 'Đỗ Quang Khải' })).toHaveAttribute('href', '/users/u-khai');
      expect(within(section).getByText('Khớp 1/1 kỹ năng: React')).toBeInTheDocument();
      expect(within(section).getByText('Đang tìm project')).toBeInTheDocument();

      await user.click(within(section).getByRole('button', { name: 'Mời Đỗ Quang Khải' }));
      const dialog = await screen.findByRole('dialog', { name: 'Mời Đỗ Quang Khải vào nhóm' });
      expect(within(dialog).getByText('Web bán sách')).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: 'Gửi lời mời' }));
      await user.click(await within(dialog).findByRole('button', { name: 'Xong' }));

      expect(within(section).getByRole('button', { name: 'Đã mời Đỗ Quang Khải' })).toHaveAttribute('aria-disabled', 'true');
      expect(within(section).getByRole('button', { name: 'Mời Trần Quốc Bảo' })).toBeInTheDocument();
    });

    it('vào từ liên kết thì chỉ cuộn tới một lần; từ chối người làm danh sách tải lại thì không cuộn nữa', async () => {
      const post = await recruit();
      mockDb.session.start('u-minh-tuan');
      await (await import('../features/posts/api/membership-api.mock')).createJoinRequest(post.id, 'Cho mình tham gia với');
      mockDb.session.start('u-demo');
      const load = vi.spyOn(suggestionsApi, 'suggestedMembers');
      const scroll = vi.spyOn(Element.prototype, 'scrollIntoView');
      const scrolls = () => scroll.mock.contexts.filter((el) => (el as Element).id === SUGGESTED_MEMBERS_ID).length;

      const { user } = renderAt(`/posts/${post.id}#${SUGGESTED_MEMBERS_ID}`);
      await screen.findByRole('link', { name: 'Đỗ Quang Khải' });
      expect(scrolls()).toBe(1);

      await user.click(screen.getByRole('button', { name: 'Yêu cầu tham gia (1)' }));
      await user.click(await screen.findByRole('button', { name: 'Từ chối Minh Tuấn' }));
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: /Từ chối/ }));
      await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(document.getElementById(SUGGESTED_MEMBERS_ID)).toHaveTextContent('Đỗ Quang Khải'));
      expect(scrolls()).toBe(1);
    });

    it('không có ai phù hợp thì nói rõ và dẫn tới tìm người', async () => {
      vi.spyOn(suggestionsApi, 'suggestedMembers').mockResolvedValue({ items: [] });
      const post = await recruit();
      renderAt(`/posts/${post.id}`);
      expect(await screen.findByText(/Chưa có sinh viên nào khớp/)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Tìm người' })).toHaveAttribute('href', '/search?tab=people');
    });

    it('không phải chủ bài thì không có mục này và không gọi API', async () => {
      const spy = vi.spyOn(suggestionsApi, 'suggestedMembers');
      renderAt('/posts/post-on-thi-csdl');
      await screen.findByText(/Cho mình 1 slot với/);
      expect(screen.queryByRole('heading', { name: 'Đồng đội phù hợp' })).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: 'Xem đồng đội phù hợp' })).not.toBeInTheDocument();
      expect(spy).not.toHaveBeenCalled();
    });
  });
});
