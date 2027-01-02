import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
import { mockDb } from '../test/mock-db';
import { CommunityPage } from './CommunityPage';

function renderAt(path: string) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/communities/:roomId" element={<CommunityPage />} />
          <Route path="/communities" element={<p>Danh sách cộng đồng</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return { user: userEvent.setup() };
}

/** Mock: Sinh viên Demo là chủ "web-nang-cao"; Minh Tuấn, Trần Thị Nga là thành viên; Lê Văn T., Phạm H. đang xin vào. */
describe('Tab Thành viên của cộng đồng', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    localStorage.clear();
    mockDb.session.start('u-demo');
  });

  it('AC-F03-18: chủ cộng đồng thấy số yêu cầu trên tab, duyệt một người và từ chối người còn lại', async () => {
    const success = vi.spyOn(toast, 'success');
    const { user } = renderAt('/communities/web-nang-cao?tab=members');

    const tab = await screen.findByRole('tab', { name: /Thành viên\s*2 yêu cầu đang chờ duyệt/ });
    expect(tab).toHaveAttribute('aria-selected', 'true');
    const pending = screen.getByRole('region', { name: /Yêu cầu tham gia/ });
    await within(pending).findByText('Lê Văn T.');

    await user.click(within(pending).getByRole('button', { name: 'Duyệt Lê Văn T.' }));
    await waitFor(() => expect(within(pending).queryByText('Lê Văn T.')).not.toBeInTheDocument());
    expect(success).toHaveBeenCalledWith('Đã duyệt Lê Văn T. vào cộng đồng.');
    const members = screen.getByRole('region', { name: /^Thành viên/ });
    expect(within(members).getByRole('link', { name: 'Lê Văn T.' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Thành viên\s*1 yêu cầu/ })).toBeInTheDocument();

    await user.click(within(pending).getByRole('button', { name: 'Từ chối Phạm H.' }));
    expect(await within(pending).findByText(/Không có yêu cầu nào đang chờ/)).toBeInTheDocument();
    expect(success).toHaveBeenCalledWith('Đã từ chối yêu cầu của Phạm H..');
    expect(screen.getByRole('tab', { name: /^Thành viên$/ })).toBeInTheDocument();
  });

  it('AC-F03-18: chủ đặt điều hành viên, gỡ quyền và mời thành viên ra (có hỏi lại); dòng của chính mình không có menu', async () => {
    const { user } = renderAt('/communities/web-nang-cao?tab=members');
    const members = await screen.findByRole('region', { name: /^Thành viên/ });
    await within(members).findByText('Minh Tuấn');
    expect(within(members).queryByRole('button', { name: 'Tùy chọn cho Sinh viên Demo' })).not.toBeInTheDocument();

    await user.click(within(members).getByRole('button', { name: 'Tùy chọn cho Minh Tuấn' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Đặt làm điều hành viên' }));
    const row = within(members).getByText('Minh Tuấn').closest('li')!;
    expect(await within(row).findByText('Điều hành viên')).toBeInTheDocument();

    await user.click(within(members).getByRole('button', { name: 'Tùy chọn cho Minh Tuấn' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Gỡ quyền điều hành' }));
    await waitFor(() => expect(within(row).queryByText('Điều hành viên')).not.toBeInTheDocument());

    await user.click(within(members).getByRole('button', { name: 'Tùy chọn cho Trần Thị Nga' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Mời ra khỏi cộng đồng' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Mời Trần Thị Nga ra khỏi cộng đồng?' });
    await user.click(within(dialog).getByRole('button', { name: 'Mời ra' }));
    await waitFor(() => expect(within(members).queryByText('Trần Thị Nga')).not.toBeInTheDocument());
  });

  it('AC-F03-22: chủ chặn thành viên và người đang chờ (có hỏi lại), thấy họ ở mục Đã chặn, bỏ chặn được; người bị chặn thấy màn khóa', async () => {
    const success = vi.spyOn(toast, 'success');
    const { user } = renderAt('/communities/web-nang-cao?tab=members');
    const members = await screen.findByRole('region', { name: /^Thành viên/ });
    await within(members).findByText('Minh Tuấn');
    const bannedList = screen.getByRole('region', { name: /^Đã chặn/ });
    expect(await within(bannedList).findByText(/Bạn chưa chặn ai/)).toBeInTheDocument();

    await user.click(within(members).getByRole('button', { name: 'Tùy chọn cho Minh Tuấn' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Chặn khỏi cộng đồng' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Chặn Minh Tuấn khỏi cộng đồng?' });
    await user.click(within(dialog).getByRole('button', { name: 'Chặn' }));
    await waitFor(() => expect(within(members).queryByText('Minh Tuấn')).not.toBeInTheDocument());
    expect(within(bannedList).getByRole('link', { name: 'Minh Tuấn' })).toBeInTheDocument();
    expect(success).toHaveBeenCalledWith('Đã chặn Minh Tuấn khỏi cộng đồng.');

    const pending = screen.getByRole('region', { name: /Yêu cầu tham gia/ });
    await user.click(within(pending).getByRole('button', { name: 'Tùy chọn cho yêu cầu của Phạm H.' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Chặn khỏi cộng đồng' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Chặn' }));
    await waitFor(() => expect(within(pending).queryByText('Phạm H.')).not.toBeInTheDocument());
    expect(within(bannedList).getByRole('link', { name: 'Phạm H.' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Thành viên\s*1 yêu cầu/ })).toBeInTheDocument();

    await user.click(within(bannedList).getByRole('button', { name: 'Bỏ chặn Phạm H.' }));
    await waitFor(() => expect(within(bannedList).queryByText('Phạm H.')).not.toBeInTheDocument());
    expect(success).toHaveBeenCalledWith('Đã bỏ chặn Phạm H.. Người này có thể xin tham gia lại.');
  });

  it('AC-F03-22: người bị chặn: màn khóa nêu lý do, nút tham gia bị khóa', async () => {
    mockDb.session.start('u-demo');
    const { communitiesApi } = await import('../features/communities');
    await communitiesApi.banMember('web-nang-cao', 'u-minh-tuan');
    mockDb.session.start('u-minh-tuan');
    renderAt('/communities/web-nang-cao');
    expect(await screen.findByText(/Chủ cộng đồng đã chặn bạn/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bạn đã bị chặn/ })).toBeDisabled();
  });

  it('tìm thành viên theo tên; không khớp thì báo rõ', async () => {
    const { user } = renderAt('/communities/web-nang-cao?tab=members');
    const members = await screen.findByRole('region', { name: /^Thành viên/ });
    await within(members).findByText('Minh Tuấn');
    await user.type(within(members).getByRole('searchbox', { name: 'Tìm thành viên theo tên' }), 'nga');
    await waitFor(() => expect(within(members).queryByText('Minh Tuấn')).not.toBeInTheDocument());
    expect(within(members).getByText('Trần Thị Nga')).toBeInTheDocument();

    await user.clear(within(members).getByRole('searchbox'));
    await user.type(within(members).getByRole('searchbox'), 'zzz');
    expect(await within(members).findByRole('heading', { name: 'Không có thành viên nào khớp' })).toBeInTheDocument();
  });

  it('AC-F03-18: thành viên thường: không có mục yêu cầu, không có menu thao tác, không có nút cài đặt', async () => {
    renderAt('/communities/dsa?tab=members');
    const members = await screen.findByRole('region', { name: /^Thành viên/ });
    await waitFor(() => expect(within(members).queryByRole('status')).not.toBeInTheDocument());
    expect(screen.queryByRole('region', { name: /Yêu cầu tham gia/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /^Đã chặn/ })).not.toBeInTheDocument();
    expect(within(members).queryByRole('button', { name: /^Tùy chọn cho/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cài đặt cộng đồng' })).not.toBeInTheDocument();
  });

  it('người chưa tham gia không thấy tab Thành viên; ?tab=members quay về tab mặc định', async () => {
    renderAt('/communities/react-vn?tab=members');
    await screen.findByRole('tab', { name: /Bài viết/ });
    expect(screen.queryByRole('tab', { name: /Thành viên/ })).not.toBeInTheDocument();
  });

  it('phím mũi tên, Home, End đổi giữa 3 tab', async () => {
    const { user } = renderAt('/communities/web-nang-cao?tab=posts');
    const posts = await screen.findByRole('tab', { name: /Bài viết/ });
    posts.focus();
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: /Thành viên/ })).toHaveFocus();
    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: /Bài viết/ })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: /Thành viên/ })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('Cài đặt cộng đồng', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    localStorage.clear();
    mockDb.session.start('u-demo');
  });

  it('chủ sửa mô tả và chế độ hiển thị; tên quá ngắn bị chặn; lưu trữ cần xác nhận', async () => {
    const success = vi.spyOn(toast, 'success');
    const { user } = renderAt('/communities/web-nang-cao?tab=members');
    await user.click(await screen.findByRole('button', { name: 'Cài đặt cộng đồng' }));
    const dialog = await screen.findByRole('dialog', { name: 'Cài đặt cộng đồng' });

    const name = within(dialog).getByRole('textbox', { name: /Tên cộng đồng/ });
    await user.clear(name);
    await user.type(name, 'ab');
    await user.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await within(dialog).findByText('Tên cộng đồng cần ít nhất 3 ký tự.')).toBeInTheDocument();

    await user.type(name, 'c – nhóm web');
    await user.selectOptions(within(dialog).getByRole('combobox', { name: /Ai được xem/ }), 'PRIVATE');
    expect(within(dialog).getByText(/bạn hoặc điều hành viên duyệt mới vào được/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Cài đặt cộng đồng' })).not.toBeInTheDocument());
    expect(success).toHaveBeenCalledWith('Đã lưu cài đặt cộng đồng.');
    expect(screen.getByText('abc – nhóm web')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cài đặt cộng đồng' }));
    await user.click(await screen.findByRole('button', { name: 'Lưu trữ…' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Lưu trữ cộng đồng?' });
    await user.click(within(confirm).getByRole('button', { name: 'Hủy' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
