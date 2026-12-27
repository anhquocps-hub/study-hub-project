import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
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
});
