import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/http-client';
import { mockDb } from '../../../test/mock-db';
import * as api from '../api/notifications-api.mock';
import { NotificationBell } from '../components/NotificationBell';
import { NotificationCenter } from '../components/NotificationCenter';
import type { Notification } from '../model/notification-schemas';

const make = (i: number, extra: Partial<Notification> = {}): Notification => ({
  id: `n-${i}`, type: 'COMMENT_CREATED', actor: { id: `u-${i}`, fullName: `Người ${i}`, avatarUrl: null },
  postId: 'post-1', commentId: `c-${i}`, excerpt: `Nội dung ${i}`, count: null, targetType: null, outcome: null, label: null,
  spaceId: null, communityId: null, groupName: '', read: true, createdAt: new Date(Date.now() - i * 60_000).toISOString(), ...extra,
});

function renderCenter(path = '/notifications') {
  render(
    <MemoryRouter initialEntries={[path]}>
      <NotificationBell />
      <NotificationCenter />
    </MemoryRouter>,
  );
  return userEvent.setup();
}

const list = () => screen.findByRole('list', { name: 'Danh sách thông báo' });

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start('u-demo');
  api.resetMockNotifications(Array.from({ length: 25 }, (_, i) => make(i, { read: i !== 1 && i !== 22 })));
});

describe('F11b — trang Thông báo', () => {
  it('AC-F11b-07: tải thêm trang sau, không trùng', async () => {
    const user = renderCenter();
    expect(within(await list()).getAllByRole('listitem')).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: 'Xem thêm thông báo' }));
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Danh sách thông báo' })).getAllByRole('listitem')).toHaveLength(25));
    expect(screen.queryByRole('button', { name: 'Xem thêm thông báo' })).toBeNull();
  });

  it('AC-F11b-07: lọc chưa đọc; đánh dấu tất cả thì danh sách trống và chuông về 0', async () => {
    const user = renderCenter();
    await list();
    await user.click(screen.getByRole('button', { name: 'Chưa đọc (2)' }));
    await waitFor(() => expect(within(screen.getByRole('list', { name: 'Danh sách thông báo' })).getAllByRole('listitem')).toHaveLength(2));
    expect(screen.getByRole('button', { name: 'Thông báo (2 chưa đọc)' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }));
    expect(await screen.findByText('Bạn đã đọc hết thông báo')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Thông báo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' })).toBeDisabled();
  });

  it('AC-F11b-07: thông báo realtime lên đầu trang, kể cả khi đang trống', async () => {
    api.resetMockNotifications([]);
    renderCenter();
    expect(await screen.findByText('Chưa có thông báo nào')).toBeInTheDocument();
    act(() => api.emitMockNotification(make(99, { read: false })));
    expect(within(await list()).getByText('Người 99')).toBeInTheDocument();
  });

  it('AC-F11b-07: tải lỗi thì có nút thử lại', async () => {
    const start = vi.spyOn(mockDb, 'delay').mockRejectedValue(new ApiError(500, 'Máy chủ đang bận.'));
    render(
      <MemoryRouter>
        <NotificationCenter />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Máy chủ đang bận.')).toBeInTheDocument();
    start.mockResolvedValue(undefined);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await list()).toBeInTheDocument();
  });

  it('AC-F11b-05: câu báo kết quả báo cáo cho từng loại nội dung và kết luận', async () => {
    const result = (i: number, extra: Partial<Notification>) =>
      make(i, { type: 'REPORT_RESOLVED', actor: null, postId: null, commentId: null, excerpt: null, outcome: 'RESOLVED', ...extra });
    api.resetMockNotifications([
      result(1, { targetType: 'POST', label: 'Bán đề thi' }),
      result(2, { targetType: 'COMMENT', label: 'Bình luận ở bài “Ôn thi”', outcome: 'REJECTED' }),
    ]);
    renderCenter();
    const items = within(await list()).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Báo cáo của bạn về bài “Bán đề thi” đã được xử lý');
    expect(items[1]).toHaveTextContent('Báo cáo của bạn về bình luận ở bài “Ôn thi” đã được xem xét: không vi phạm');
  });
});
