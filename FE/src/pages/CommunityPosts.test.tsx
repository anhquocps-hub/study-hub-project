import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { choosePostType } from '../test/post-form';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
import * as postsMock from '../features/posts/api/posts-api.mock';
import { mockDb } from '../test/mock-db';
import { CommunityPage } from './CommunityPage';
import { PostDetailPage } from './PostDetailPage';

function renderAt(path: string) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/communities/:roomId" element={<CommunityPage />} />
          <Route path="/posts/:postId" element={<PostDetailPage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return { user: userEvent.setup() };
}

/** Người khác (u-khac) đăng một bài trong cộng đồng rồi trả phiên về u-demo. */
async function postAsOther(communityId: string, content: string) {
  mockDb.session.start('u-khac');
  const post = await postsMock.createPost({ type: 'GENERAL', content, tags: [], attachmentIds: [], mentionIds: [], communityId });
  mockDb.session.start('u-demo');
  return post;
}

describe('Bài viết trong cộng đồng (chỉ thành viên xem)', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    localStorage.clear();
    mockDb.session.start('u-demo');
  });

  it('thành viên: cộng đồng môn học mở tab Bài viết, đăng bài chọn sẵn cộng đồng và bài hiện chip khóa', async () => {
    const { user } = renderAt('/communities/web-nang-cao');

    const postsTab = await screen.findByRole('tab', { name: /Bài viết/ });
    expect(postsTab).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByRole('heading', { name: 'Chưa có bài viết nào' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Đăng bài trong Lập trình Web Nâng cao/ }));
    expect(screen.getByRole('button', { name: 'Đăng ở: Lập trình Web Nâng cao' })).toBeInTheDocument();
    expect(screen.getByText('Chỉ thành viên Lập trình Web Nâng cao xem được bài này.')).toBeInTheDocument();
    await choosePostType(user, 'GENERAL');
    await user.type(screen.getByLabelText('Nội dung bài viết'), 'Ai có slide buổi 5 không?');
    await user.click(screen.getByRole('button', { name: 'Đăng' }));

    const article = await screen.findByRole('article', { name: /Ai có slide buổi 5/ });
    expect(within(article).getByRole('link', { name: /Lập trình Web Nâng cao.*chỉ thành viên/ })).toHaveAttribute(
      'href',
      '/communities/web-nang-cao',
    );
  });

  it('người ngoài: chỉ thấy số bài và nút Tham gia; tham gia xong thấy bài ngay', async () => {
    await postAsOther('react-vn', 'Bài kín của React VN');
    const { user } = renderAt('/communities/react-vn?tab=posts');

    expect(await screen.findByRole('heading', { name: 'Có 1 bài viết trong cộng đồng' })).toBeInTheDocument();
    expect(screen.queryByText('Bài kín của React VN')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tham gia' }));
    expect(await screen.findByText('Bài kín của React VN')).toBeInTheDocument();
  });

  it('cộng đồng sở thích mặc định mở Chat; đổi tab bằng phím mũi tên', async () => {
    const { user } = renderAt('/communities/react-vn');
    const chatTab = await screen.findByRole('tab', { name: 'Chat' });
    expect(chatTab).toHaveAttribute('aria-selected', 'true');

    chatTab.focus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: /Bài viết/ })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Bài viết/ })).toHaveFocus();
  });

  it('mở link bài cộng đồng khi chưa tham gia: màn khóa kèm đường tới cộng đồng', async () => {
    const post = await postAsOther('react-vn', 'Bài kín để thử link');
    renderAt(`/posts/${post.id}`);

    expect(
      await screen.findByRole('heading', { name: 'Bài này chỉ dành cho thành viên React Developers Việt Nam' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Xem cộng đồng React Developers Việt Nam' })).toHaveAttribute(
      'href',
      '/communities/react-vn',
    );
    expect(screen.queryByText('Bài kín để thử link')).not.toBeInTheDocument();
  });

  it('chia sẻ bài cộng đồng: chỉ có sao chép liên kết, không gửi vào chat', async () => {
    const post = await postsMock.createPost({
      type: 'GENERAL',
      content: 'Bài của mình trong cộng đồng DSA',
      tags: [],
      attachmentIds: [],
      mentionIds: [],
      communityId: 'dsa',
    });
    const { user } = renderAt(`/posts/${post.id}`);
    await screen.findByText('Bài của mình trong cộng đồng DSA');

    await user.click(screen.getByRole('button', { name: /Chia sẻ/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Chia sẻ bài viết' });
    expect(within(dialog).getByText(/người\s+nhận cần là thành viên mới xem được/)).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: /^Gửi tới/ })).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: /Sao chép liên kết/ }));
    expect(await navigator.clipboard.readText()).toBe(`${window.location.origin}/posts/${post.id}`);
  });
});
