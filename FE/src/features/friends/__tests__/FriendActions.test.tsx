import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as friendsApi from '../api/friends-api';
import { FriendActions } from '../components/FriendActions';

vi.mock('../api/friends-api');
vi.mock('../../chat', () => ({ onUserEvent: () => () => undefined }));

const api = vi.mocked(friendsApi);
const lan = { id: 'u-lan', fullName: 'Nguyễn Thị Lan' };

function renderActions() {
  render(
    <MemoryRouter initialEntries={['/users/u-lan']}>
      <Routes>
        <Route path="/users/:id" element={<FriendActions user={lan} />} />
        <Route path="/messages/:id" element={<p>Trang tin nhắn</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

beforeEach(() => vi.resetAllMocks());

describe('Nút kết bạn trên hồ sơ', () => {
  it('chưa là bạn: "Kết bạn" gửi lời mời rồi chuyển sang "Đã gửi lời mời"', async () => {
    api.getFriendship.mockResolvedValue({ status: 'NONE', requestId: null });
    api.sendFriendRequest.mockResolvedValue({ status: 'OUTGOING', requestId: 'r1' });
    const user = renderActions();
    await user.click(await screen.findByRole('button', { name: 'Kết bạn' }));
    expect(api.sendFriendRequest).toHaveBeenCalledWith('u-lan');
    expect(await screen.findByText('Đã gửi lời mời kết bạn')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hủy lời mời' })).toBeInTheDocument();
  });

  it('người kia đã mời mình: hiện "Chấp nhận kết bạn" và "Từ chối"', async () => {
    api.getFriendship.mockResolvedValue({ status: 'INCOMING', requestId: 'r2' });
    api.acceptFriendRequest.mockResolvedValue({ status: 'FRIENDS', requestId: null });
    const user = renderActions();
    expect(await screen.findByRole('button', { name: 'Từ chối' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Chấp nhận kết bạn' }));
    expect(api.acceptFriendRequest).toHaveBeenCalledWith('r2');
    expect(await screen.findByRole('button', { name: 'Nhắn tin' })).toBeInTheDocument();
  });

  it('đã là bạn: "Nhắn tin" mở cuộc trò chuyện; "Hủy kết bạn" phải xác nhận', async () => {
    api.getFriendship.mockResolvedValue({ status: 'FRIENDS', requestId: null });
    api.openConversation.mockResolvedValue({
      id: 'c1',
      channelId: 'ch1',
      user: { ...lan, avatarUrl: null, universityName: null },
      lastMessage: null,
      unread: false, otherReadAt: null,
      canMessage: true,
    });
    const user = renderActions();
    await user.click(await screen.findByRole('button', { name: 'Bạn bè' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Hủy kết bạn' }));
    expect(await screen.findByRole('alertdialog', { name: /Hủy kết bạn với Nguyễn Thị Lan/ })).toBeInTheDocument();
    expect(api.unfriend).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Hủy' }));

    await user.click(screen.getByRole('button', { name: 'Nhắn tin' }));
    expect(await screen.findByText('Trang tin nhắn')).toBeInTheDocument();
  });
});
