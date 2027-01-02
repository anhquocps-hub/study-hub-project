import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import * as api from '../api/notifications-api.mock';
import { NotificationBell } from '../components/NotificationBell';
import type { Notification } from '../model/notification-schemas';

const base: Notification = {
  id: 'n-1', type: 'JOIN_REQUEST_CREATED', actor: { id: 'u-khai', fullName: 'Đỗ Quang Khải', avatarUrl: null },
  postId: 'post-1', commentId: null, excerpt: null, count: null, targetType: null, outcome: null, label: null, spaceId: null, communityId: null, groupName: 'Expense Tracker', read: false, createdAt: new Date().toISOString(),
};

function Where() {
  const { pathname, hash } = useLocation();
  return <p data-testid="where">{pathname + hash}</p>;
}

function renderBell() {
  render(
    <MemoryRouter initialEntries={['/']}>
      <NotificationBell />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start('u-demo');
  api.resetMockNotifications([
    base,
    { ...base, id: 'n-2', type: 'JOIN_REQUEST_ACCEPTED', actor: { id: 'u-tuan', fullName: 'Trần Minh Tuấn', avatarUrl: null }, spaceId: 'space-1', communityId: null, groupName: 'Ôn thi CSDL', read: true },
  ]);
});

describe('F11 — chuông thông báo', () => {
  it('AC-F11-02: hiện số chưa đọc, mở danh sách với câu mô tả', async () => {
    const user = renderBell();
    const bell = await screen.findByRole('button', { name: 'Thông báo (1 chưa đọc)' });
    await user.click(bell);
    const panel = screen.getByRole('region', { name: 'Danh sách thông báo' });
    expect(within(panel).getByText('Đỗ Quang Khải')).toBeInTheDocument();
    expect(within(panel).getAllByRole('listitem')).toHaveLength(2);
    expect(within(panel).getByLabelText('Chưa đọc')).toBeInTheDocument();
  });

  it('AC-F11-01: thông báo realtime lên đầu danh sách và tăng số', async () => {
    const user = renderBell();
    await screen.findByRole('button', { name: 'Thông báo (1 chưa đọc)' });
    act(() => api.emitMockNotification({ ...base, id: 'n-3', actor: { id: 'u-lan', fullName: 'Phạm Thị Lan', avatarUrl: null } }));
    const bell = screen.getByRole('button', { name: 'Thông báo (2 chưa đọc)' });
    await user.click(bell);
    expect(within(screen.getAllByRole('listitem')[0]).getByText('Phạm Thị Lan')).toBeInTheDocument();
  });

  it('AC-F11-04: bấm thông báo thì đánh dấu đã đọc và đi tới nơi liên quan; đọc tất cả thì về 0', async () => {
    const user = renderBell();
    await user.click(await screen.findByRole('button', { name: 'Thông báo (1 chưa đọc)' }));
    await user.click(screen.getByRole('button', { name: /Đỗ Quang Khải muốn tham gia/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/posts/post-1');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thông báo' })).toBeInTheDocument());
    expect(screen.queryByRole('region', { name: 'Danh sách thông báo' })).toBeNull();

    act(() => api.emitMockNotification({ ...base, id: 'n-4' }));
    await user.click(screen.getByRole('button', { name: 'Thông báo (1 chưa đọc)' }));
    await user.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc tất cả' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thông báo' })).toBeInTheDocument());
    expect(screen.queryByLabelText('Chưa đọc')).toBeNull();
  });

  it('AC-F11b-01: thông báo bình luận hiện trích đoạn, bấm vào thì mở đúng bài và bình luận', async () => {
    const user = renderBell();
    await screen.findByRole('button', { name: 'Thông báo (1 chưa đọc)' });
    act(() => api.emitMockNotification({ ...base, id: 'n-5', type: 'COMMENT_CREATED', commentId: 'c-1', excerpt: 'Mình làm được phần Frontend', groupName: '' }));
    await user.click(screen.getByRole('button', { name: 'Thông báo (2 chưa đọc)' }));
    await user.click(screen.getByRole('button', { name: /Đỗ Quang Khải đã bình luận bài của bạn: “Mình làm được phần Frontend”/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/posts/post-1#comment-c-1');
  });

  it('AC-F11b-02: thông báo trả lời bình luận có câu riêng và mở đúng phản hồi', async () => {
    const user = renderBell();
    await screen.findByRole('button', { name: 'Thông báo (1 chưa đọc)' });
    act(() => api.emitMockNotification({ ...base, id: 'n-6', type: 'REPLY_CREATED', commentId: 'c-2', excerpt: 'Mình trả lời nhé', groupName: '' }));
    await user.click(screen.getByRole('button', { name: 'Thông báo (2 chưa đọc)' }));
    await user.click(screen.getByRole('button', { name: /Đỗ Quang Khải đã trả lời bình luận của bạn: “Mình trả lời nhé”/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/posts/post-1#comment-c-2');
  });

  it('AC-F11b-03/04: câu của lượt thích đã gộp và của nhắc tên, bấm vào mở đúng bài', async () => {
    const user = renderBell();
    await screen.findByRole('button', { name: 'Thông báo (1 chưa đọc)' });
    act(() => {
      api.emitMockNotification({ ...base, id: 'n-7', type: 'POST_LIKED', excerpt: 'Tìm đồng đội', count: 1, groupName: '' });
      api.emitMockNotification({ ...base, id: 'n-8', type: 'POST_LIKED', excerpt: 'Ôn thi CSDL', count: 5, groupName: '' });
      api.emitMockNotification({ ...base, id: 'n-9', type: 'MENTIONED', excerpt: 'Rủ bạn cùng học', groupName: '', postId: 'post-9' });
    });
    await user.click(screen.getByRole('button', { name: 'Thông báo (4 chưa đọc)' }));
    expect(screen.getByRole('button', { name: /Đỗ Quang Khải đã thích bài của bạn: “Tìm đồng đội”/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đỗ Quang Khải và 4 người khác đã thích bài của bạn: “Ôn thi CSDL”/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Đỗ Quang Khải đã nhắc tên bạn trong bài: “Rủ bạn cùng học”/ }));
    expect(screen.getByTestId('where')).toHaveTextContent('/posts/post-9');
  });

  it('đóng bằng Escape và khi bấm ra ngoài; danh sách trống thì báo rõ', async () => {
    api.resetMockNotifications([]);
    const user = renderBell();
    const bell = await screen.findByRole('button', { name: 'Thông báo' });
    await user.click(bell);
    expect(await screen.findByText('Chưa có thông báo nào.')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Danh sách thông báo' })).toBeNull();
    await user.click(bell);
    await user.click(screen.getByTestId('where'));
    expect(screen.queryByRole('region', { name: 'Danh sách thông báo' })).toBeNull();
  });
});
