import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import * as chatApi from '../api/chat-api.mock';
import { MembersPanel } from '../components/MembersPanel';
import { NotificationSettingsDialog } from '../components/NotificationSettingsDialog';
import { applyPresence } from '../hooks/useGroupRealtime';
import type { ChannelMembers } from '../model/chat-schemas';
import { renderMarkdown } from '../utils/markdown';

beforeEach(() => {
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start('u-demo');
});

const member = (id: string, fullName: string, role: 'OWNER' | 'MODERATOR' | 'MEMBER' = 'MEMBER') => ({
  id,
  fullName,
  avatarUrl: null,
  role,
});

describe('applyPresence', () => {
  const data: ChannelMembers = {
    onlineCount: 1,
    offlineCount: 2,
    online: [member('a', 'An')],
    offline: [member('c', 'Cường', 'OWNER'), member('b', 'Bình')],
  };

  it('chuyển người sang Trực tuyến, giữ thứ tự vai trò rồi tên', () => {
    const next = applyPresence(data, 'c', true)!;
    expect(next.onlineCount).toBe(2);
    expect(next.offlineCount).toBe(1);
    expect(next.online.map((m) => m.id)).toEqual(['c', 'a']);
    expect(next.offline.map((m) => m.id)).toEqual(['b']);
  });

  it('không đổi khi trạng thái đã đúng; null khi người đó không có trong danh sách', () => {
    expect(applyPresence(data, 'a', true)).toBe(data);
    expect(applyPresence(data, 'x', true)).toBeNull();
  });
});

describe('MembersPanel', () => {
  it('chia Trực tuyến / Ngoại tuyến kèm số người và vai trò', async () => {
    render(
      <MemoryRouter>
        <MembersPanel channelId="et-chung" />
      </MemoryRouter>,
    );
    const online = await screen.findByRole('region', { name: /Trực tuyến: 3 người/ });
    const offline = screen.getByRole('region', { name: /Ngoại tuyến: 2 người/ });
    expect(within(online).getByRole('link', { name: 'Lê Nam , Trưởng nhóm , đang trực tuyến' })).toBeInTheDocument();
    expect(within(offline).getAllByRole('link', { name: /ngoại tuyến/ })).toHaveLength(2);
  });
});

describe('NotificationSettingsDialog', () => {
  it('đổi mức thông báo, tắt tiếng rồi bật lại', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { unmount } = render(
      <NotificationSettingsDialog kind="SPACE" groupId="g-test" groupName="Nhóm thử" userId="u-demo" onClose={onClose} />,
    );
    const dialog = await screen.findByRole('dialog', { name: 'Thông báo của Nhóm thử' });
    const save = within(dialog).getByRole('button', { name: 'Lưu' });
    expect(within(dialog).getByRole('radio', { name: /Tất cả tin nhắn/ })).toBeChecked();
    expect(save).toBeDisabled();

    await user.click(within(dialog).getByRole('radio', { name: /Chỉ khi được nhắc/ }));
    await user.click(save);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await chatApi.listNotificationSettings()).toContainEqual(expect.objectContaining({ kind: 'SPACE', groupId: 'g-test', level: 'MENTIONS' }));
    unmount();

    render(<NotificationSettingsDialog kind="SPACE" groupId="g-test" groupName="Nhóm thử" userId="u-demo" onClose={onClose} />);
    expect(await screen.findByRole('radio', { name: /Chỉ khi được nhắc/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Đến khi tôi bật lại' }));
    expect(await screen.findByText(/Đang tắt tiếng/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bật lại' }));
    expect(await screen.findByRole('button', { name: '15 phút' })).toBeInTheDocument();
  });
});

describe('Đánh dấu @nhắc tên', () => {
  it('bọc tên được nhắc trong tin', () => {
    render(<div>{renderMarkdown('Chào @Lê Nam nhé', undefined, { names: ['Lê Nam'], className: 'mention' })}</div>);
    const mark = screen.getByText('@Lê Nam');
    expect(mark).toHaveClass('mention');
  });
});
