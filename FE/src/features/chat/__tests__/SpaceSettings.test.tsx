import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import * as chatApi from '../api/chat-api.mock';
import { SpaceSettings } from '../components/SpaceSettings';
import type { ChatRoom } from '../model/chat-schemas';
import { canManage } from '../model/space-schemas';

async function renderMenu(patch: Partial<ChatRoom>) {
  const room = { ...(await chatApi.getRoom('SPACE', 'expense-tracker')), id: crypto.randomUUID(), ...patch };
  const onChanged = vi.fn();
  const onRolesChanged = vi.fn();
  render(
    <MemoryRouter>
      <SpaceSettings room={room} onChanged={onChanged} onRolesChanged={onRolesChanged} />
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), onChanged, onRolesChanged };
}

beforeEach(() => {
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start('u-demo');
});

describe('F08 — quản lý Space', () => {
  it('quyền giống BE: chỉ tác động người cấp thấp hơn', () => {
    expect(canManage('OWNER', 'MODERATOR')).toBe(true);
    expect(canManage('MODERATOR', 'MEMBER')).toBe(true);
    expect(canManage('MODERATOR', 'MODERATOR')).toBe(false);
    expect(canManage('MEMBER', 'MEMBER')).toBe(false);
    expect(canManage(null, 'MEMBER')).toBe(false);
  });

  it('chủ nhóm: đổi vai trò và mời thành viên ra (có xác nhận)', async () => {
    const { user } = await renderMenu({ viewerRole: 'OWNER' });
    expect(screen.queryByRole('menuitem', { name: 'Rời nhóm' })).toBeNull();
    await user.click(screen.getByRole('menuitem', { name: /Thành viên/ }));
    const list = await screen.findByRole('list', { name: 'Danh sách thành viên' });
    const mai = within(list).getByText('Nguyễn Thị Mai').closest('li')!;
    await user.click(within(mai).getByRole('button', { name: 'Cho làm điều hành' }));
    await waitFor(() => expect(within(mai).getByText('Điều hành')).toBeInTheDocument());

    const tuan = within(list).getByText('Trần Minh Tuấn').closest('li')!;
    await user.click(within(tuan).getByRole('button', { name: 'Mời ra' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Mời ra' }));
    // Tải lại thì danh sách được dựng lại: tìm lại thẻ <ul> thay vì giữ tham chiếu cũ.
    await waitFor(() =>
      expect(within(screen.getByRole('list', { name: 'Danh sách thành viên' })).queryByText('Trần Minh Tuấn')).toBeNull(),
    );
  });

  it('thành viên thường: không có nút quản lý, có Rời nhóm', async () => {
    const { user } = await renderMenu({ viewerRole: 'MEMBER' });
    expect(screen.queryByRole('menuitem', { name: 'Quản lý kênh' })).toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Rời nhóm' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: /Thành viên/ }));
    const list = await screen.findByRole('list', { name: 'Danh sách thành viên' });
    expect(within(list).queryByRole('button')).toBeNull();
  });

  it('AC-F15-05: chủ nhóm tự tạo chuyển quyền chủ, có hỏi lại, phòng được tải lại ngầm', async () => {
    const { user, onRolesChanged } = await renderMenu({ viewerRole: 'OWNER', origin: 'STANDALONE' });
    await user.click(screen.getByRole('menuitem', { name: /Thành viên/ }));
    const mai = within(await screen.findByRole('list', { name: 'Danh sách thành viên' })).getByText('Nguyễn Thị Mai').closest('li')!;
    await user.click(within(mai).getByRole('button', { name: 'Chuyển quyền chủ' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Chuyển quyền chủ Expense Tracker cho Nguyễn Thị Mai?' });
    expect(dialog).toHaveTextContent('Bạn sẽ thành Điều hành viên và có thể rời nhóm sau đó.');
    await user.click(within(dialog).getByRole('button', { name: 'Chuyển quyền' }));

    await waitFor(() => {
      const row = within(screen.getByRole('list', { name: 'Danh sách thành viên' })).getByText('Nguyễn Thị Mai').closest('li')!;
      expect(within(row).getByText('Trưởng nhóm')).toBeInTheDocument();
    });
    expect(onRolesChanged).toHaveBeenCalledOnce();
  });

  it('Q-F15-01: nhóm từ bài tuyển thì nút chuyển quyền bị mờ và nêu lý do; điều hành viên không thấy nút', async () => {
    const { user } = await renderMenu({ viewerRole: 'OWNER', origin: 'RECRUITMENT' });
    await user.click(screen.getByRole('menuitem', { name: /Thành viên/ }));
    const buttons = await screen.findAllByRole('button', { name: 'Chuyển quyền chủ' });
    expect(buttons[0]).toBeDisabled();
    expect(buttons[0]).toHaveAccessibleDescription(/Nhóm tạo từ bài tuyển chưa chuyển quyền chủ được/);
    cleanup();

    const moderator = await renderMenu({ viewerRole: 'MODERATOR', origin: 'STANDALONE' });
    await moderator.user.click(screen.getByRole('menuitem', { name: /Thành viên/ }));
    await screen.findByRole('button', { name: 'Mời ra' });
    expect(screen.queryByRole('button', { name: 'Chuyển quyền chủ' })).toBeNull();
  });

  it('tạo kênh: kiểm tra tên; kênh mặc định không xóa được; đóng hộp thì tải lại phòng', async () => {
    const { user, onChanged } = await renderMenu({ viewerRole: 'OWNER' });
    await user.click(screen.getByRole('menuitem', { name: 'Quản lý kênh' }));
    const input = screen.getByRole('textbox', { name: 'Tên kênh mới' });
    await user.type(input, 'Kênh có dấu');
    await user.click(screen.getByRole('button', { name: 'Tạo kênh' }));
    expect(screen.getByRole('alert')).toHaveTextContent('chữ không dấu');

    await user.clear(input);
    await user.type(input, 'frontend');
    await user.click(screen.getByRole('button', { name: 'Tạo kênh' }));
    const list = await screen.findByRole('list', { name: 'Danh sách kênh' });
    await waitFor(() => expect(within(list).getByText('#frontend')).toBeInTheDocument());
    const general = within(list).getByText('#general').closest('li')!;
    expect(within(general).queryByRole('button', { name: 'Xóa' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Đóng' }));
    expect(onChanged).toHaveBeenCalled();
  });
});
