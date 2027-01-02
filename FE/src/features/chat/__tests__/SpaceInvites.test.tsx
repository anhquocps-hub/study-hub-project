import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { JoinSpacePage } from '../../../pages/JoinSpacePage';
import { SpacesPage } from '../../../pages/SpacesPage';
import { mockDb } from '../../../test/mock-db';
import * as spaceApi from '../api/space-api.mock';
import { CreateSpaceDialog } from '../components/CreateSpaceDialog';
import { InviteMembersDialog } from '../components/InviteMembersDialog';
import { SpaceInvitesList } from '../components/SpaceInvitesList';

beforeEach(() => {
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start('u-demo');
});

function renderAt(path: string, element: React.ReactNode, routePath = path) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path={routePath} element={element} />
        <Route path="/spaces/:id" element={<p>Đang ở nhóm</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return userEvent.setup();
}

describe('Tạo không gian nhóm', () => {
  it('AC-F08-05: báo lỗi tên quá ngắn, tạo xong thì vào nhóm mới', async () => {
    const user = renderAt('/', <CreateSpaceDialog onClose={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Tạo không gian nhóm' });
    await user.type(within(dialog).getByRole('textbox', { name: /Tên nhóm/ }), 'ab');
    await user.click(within(dialog).getByRole('button', { name: 'Tạo nhóm' }));
    expect(await within(dialog).findByText('Tên nhóm cần ít nhất 3 ký tự.')).toBeInTheDocument();

    await user.type(within(dialog).getByRole('textbox', { name: /Tên nhóm/ }), 'c ôn thi');
    await user.click(within(dialog).getByRole('button', { name: 'Tạo nhóm' }));
    expect(await screen.findByText('Đang ở nhóm')).toBeInTheDocument();
  });
});

describe('Mời thành viên', () => {
  it('chọn bạn bè để mời; người đã trong nhóm không chọn được; tạo link mời', async () => {
    const user = renderAt('/', <InviteMembersDialog room={{ id: 'sp-test', name: 'Nhóm thử' }} onClose={() => {}} />);
    const dialog = screen.getByRole('dialog', { name: 'Mời vào Nhóm thử' });

    // Trần Minh Tuấn đã là thành viên trong mock
    const tuan = await within(dialog).findByRole('checkbox', { name: /Trần Minh Tuấn/ });
    expect(tuan).toBeDisabled();
    const send = within(dialog).getByRole('button', { name: 'Gửi lời mời' });
    expect(send).toBeDisabled();

    await user.type(within(dialog).getByRole('searchbox', { name: 'Tìm bạn bè' }), 'khoa');
    expect(within(dialog).queryByRole('checkbox', { name: /Lê Nam/ })).toBeNull();
    await user.click(within(dialog).getByRole('checkbox', { name: /Lê Đăng Khoa/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Gửi lời mời (1)' }));
    expect(await within(dialog).findByText('Đã mời')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('tab', { name: 'Link mời' }));
    await user.click(within(dialog).getByRole('button', { name: /Tạo link/ }));
    const url = await within(dialog).findByRole('textbox', { name: 'Link mời' });
    expect((url as HTMLInputElement).value).toMatch(/\/join\//);
    expect(await navigator.clipboard.readText()).toBe((url as HTMLInputElement).value);
    await user.click(within(dialog).getByRole('button', { name: 'Thu hồi link mời' }));
    expect(await within(dialog).findByText('Chưa có link nào.')).toBeInTheDocument();
  });
});

describe('Lời mời nhận được', () => {
  it('AC-F08-06: nhận lời mời thì vào nhóm', async () => {
    const user = renderAt('/me/requests', <SpaceInvitesList />);
    const item = await screen.findByRole('button', { name: 'Vào nhóm Nhóm ôn CTDL & GT' });
    expect(screen.getByText(/Lê Nam/)).toBeInTheDocument();
    await user.click(item);
    expect(await screen.findByText('Đang ở nhóm')).toBeInTheDocument();
  });
});

describe('Trang /spaces', () => {
  it('hiện thẻ nhóm với nguồn gốc, số thành viên, tin gần nhất; tab Đã đóng trống', async () => {
    const user = renderAt('/spaces', <SpacesPage />);
    const list = await screen.findByRole('list', { name: 'Nhóm đang hoạt động' });
    const card = within(list).getByRole('link', { name: /Expense Tracker/ });
    expect(within(card).getByText('Từ bài tuyển')).toBeInTheDocument();
    expect(within(card).getByText(/Tối nay họp chốt ERD/)).toBeInTheDocument();
    expect(within(card).getByText(/thành viên/)).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /Đã đóng/ }));
    expect(await screen.findByText('Chưa có nhóm nào đã đóng')).toBeInTheDocument();
  });
});

describe('Trang /join/:code', () => {
  it('AC-F08-07: xem trước nhóm rồi tham gia', async () => {
    await spaceApi.listMembers('expense-tracker'); // mock: thành viên được tạo theo người đang đăng nhập
    const link = await spaceApi.createInviteLink('expense-tracker', { expiresIn: '7d', maxUses: null });
    // Người khác mở link
    mockDb.session.start('u-other');
    const user = renderAt(`/join/${link.code}`, <JoinSpacePage />, '/join/:code');
    expect(await screen.findByRole('heading', { name: 'Expense Tracker' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tham gia nhóm' }));
    await waitFor(() => expect(screen.getByText('Đang ở nhóm')).toBeInTheDocument());
  });
});
