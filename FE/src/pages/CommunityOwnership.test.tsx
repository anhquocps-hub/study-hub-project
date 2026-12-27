import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
import { communitiesApi } from '../features/communities';
import { mockRoles } from '../test/mock-communities';
import { mockDb } from '../test/mock-db';
import { ApiError } from '../services/http-client';
import { CommunityPage } from './CommunityPage';

// Thay socket bằng bộ phát sự kiện trong bộ nhớ để giả lập BE đẩy GROUP_ROLE_CHANGED.
const listeners = vi.hoisted(() => new Map<string, Set<(payload: unknown) => void>>());
vi.mock('../features/chat/api/chat-api', async (original) => ({
  ...(await original<typeof import('../features/chat/api/chat-api')>()),
  onUserEvent: (type: string, handler: (payload: unknown) => void) => {
    const set = listeners.get(type) ?? new Set();
    listeners.set(type, set.add(handler));
    return () => set.delete(handler);
  },
}));
const emit = (type: string, payload: unknown) => act(async () => listeners.get(type)?.forEach((handler) => handler(payload)));

function renderAt(path: string) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/communities/:roomId" element={<CommunityPage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return userEvent.setup();
}

async function openTransfer(user: ReturnType<typeof userEvent.setup>) {
  const members = await screen.findByRole('region', { name: /^Thành viên/ });
  await within(members).findByText('Minh Tuấn');
  await user.click(within(members).getByRole('button', { name: 'Tùy chọn cho Minh Tuấn' }));
  await user.click(await screen.findByRole('menuitem', { name: 'Chuyển quyền chủ' }));
  return { members, dialog: await screen.findByRole('alertdialog') };
}

/** Mock: Sinh viên Demo là chủ "web-nang-cao", Minh Tuấn là thành viên. */
describe('F15 — chuyển quyền chủ cộng đồng', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    localStorage.clear();
    mockDb.session.start('u-demo');
  });

  it('AC-F15-01: chủ chuyển quyền có hỏi lại, nhãn hai người đổi, nút của chủ biến mất', async () => {
    const success = vi.spyOn(toast, 'success');
    const user = renderAt('/communities/web-nang-cao?tab=members');
    const { members, dialog } = await openTransfer(user);
    expect(dialog).toHaveAccessibleName(/^Chuyển quyền chủ .+ cho Minh Tuấn\?$/);
    expect(dialog).toHaveTextContent('Bạn sẽ thành Điều hành viên và có thể rời nhóm sau đó.');
    await user.click(within(dialog).getByRole('button', { name: 'Chuyển quyền' }));

    const rowOf = (name: string) => within(members).getByRole('link', { name }).closest('li')!;
    await waitFor(() => expect(within(rowOf('Minh Tuấn')).getByText('Chủ cộng đồng')).toBeInTheDocument());
    expect(within(rowOf('Sinh viên Demo')).getByText('Điều hành viên')).toBeInTheDocument();
    expect(success).toHaveBeenCalledWith('Đã chuyển quyền chủ cho Minh Tuấn.');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cài đặt cộng đồng' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Đã chặn/ })).not.toBeInTheDocument();

    // Điều hành viên không còn mục "Chuyển quyền chủ"
    await user.click(within(members).getByRole('button', { name: 'Tùy chọn cho Trần Thị Nga' }));
    expect(await screen.findByRole('menuitem', { name: 'Mời ra khỏi cộng đồng' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Chuyển quyền chủ' })).not.toBeInTheDocument();
  });

  it('AC-F15-02: BE từ chối thì hộp xác nhận vẫn mở, hiện lý do, vai trò giữ nguyên', async () => {
    vi.spyOn(communitiesApi, 'transferOwnership').mockRejectedValue(
      new ApiError(400, 'Tài khoản của người này đang bị khóa.', {}, { code: 'USER_BANNED' }),
    );
    const user = renderAt('/communities/web-nang-cao?tab=members');
    const { dialog } = await openTransfer(user);
    await user.click(within(dialog).getByRole('button', { name: 'Chuyển quyền' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Tài khoản của người này đang bị khóa.');
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }));
    expect(screen.getByRole('button', { name: 'Cài đặt cộng đồng' })).toBeInTheDocument();
  });

  it('AC-F15-07: được trao quyền khi đang mở trang thì thấy ngay các nút của chủ, không tải lại', async () => {
    mockRoles.set('web-nang-cao', 'u-demo', 'MEMBER');
    mockRoles.set('web-nang-cao', 'u-minh-tuan', 'OWNER');
    renderAt('/communities/web-nang-cao?tab=members');
    const members = await screen.findByRole('region', { name: /^Thành viên/ });
    const me = (await within(members).findByRole('link', { name: 'Sinh viên Demo' })).closest('li')!;
    expect(screen.queryByRole('button', { name: 'Cài đặt cộng đồng' })).not.toBeInTheDocument();

    mockRoles.set('web-nang-cao', 'u-demo', 'OWNER');
    mockRoles.set('web-nang-cao', 'u-minh-tuan', 'MODERATOR');
    await emit('GROUP_ROLE_CHANGED', { groupType: 'COMMUNITY', groupId: 'nhom-khac' });
    expect(screen.queryByRole('button', { name: 'Cài đặt cộng đồng' })).not.toBeInTheDocument();

    await emit('GROUP_ROLE_CHANGED', { groupType: 'COMMUNITY', groupId: 'web-nang-cao' });
    expect(await screen.findByRole('button', { name: 'Cài đặt cộng đồng' })).toBeInTheDocument();
    expect(await within(me).findByText('Chủ cộng đồng')).toBeInTheDocument();
    expect(me).toBeInTheDocument(); // cùng một dòng: danh sách không bị dựng lại từ đầu
    expect(within(members).getByRole('button', { name: 'Tùy chọn cho Minh Tuấn' })).toBeInTheDocument();
  });
});
