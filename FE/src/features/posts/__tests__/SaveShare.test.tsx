import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import * as postsMock from '../api/posts-api.mock';
import { PostCard } from '../components/PostCard';

const DEMO = { id: 'u-demo', fullName: 'Sinh viên Demo', avatarUrl: null };

async function renderCard() {
  mockDb.session.start(DEMO.id);
  const post = (await postsMock.listPosts()).items[0];
  render(
    <MemoryRouter>
      <PostCard post={post} currentUser={DEMO} onToggleLike={vi.fn()} onCommentCountChange={vi.fn()} />
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), post };
}

describe('Lưu và chia sẻ bài viết', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  });

  it('bấm Lưu bật / tắt trạng thái và bài hiện trong danh sách Đã lưu', async () => {
    const { user, post } = await renderCard();
    const save = screen.getByRole('button', { name: 'Lưu bài viết' });
    expect(save).toHaveAttribute('aria-pressed', 'false');

    await user.click(save);
    await waitFor(() => expect(save).toHaveAttribute('aria-pressed', 'true'));
    expect((await postsMock.listSavedPosts()).items.map((p) => p.id)).toEqual([post.id]);

    await user.click(save);
    await waitFor(() => expect(save).toHaveAttribute('aria-pressed', 'false'));
    expect((await postsMock.listSavedPosts()).items).toEqual([]);
  });

  it('Chia sẻ mở hộp thoại: gửi vào không gian nhóm và bạn bè, nút chuyển thành "Đã gửi"; tìm lọc danh sách', async () => {
    const { user } = await renderCard();
    await user.click(screen.getByRole('button', { name: 'Chia sẻ' }));
    const dialog = await screen.findByRole('dialog', { name: 'Chia sẻ bài viết' });

    await user.click(await within(dialog).findByRole('button', { name: 'Gửi tới Expense Tracker' }));
    await within(dialog).findByText('Đã gửi');

    await user.type(within(dialog).getByRole('searchbox', { name: /Tìm không gian nhóm/ }), 'quoc bao');
    expect(within(dialog).queryByText('Expense Tracker')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Gửi tới Trần Quốc Bảo' }));
    await waitFor(() => expect(within(dialog).getAllByText('Đã gửi')).toHaveLength(1));
    expect(within(dialog).getByRole('button', { name: /Sao chép liên kết/ })).toBeInTheDocument();
  });
});
