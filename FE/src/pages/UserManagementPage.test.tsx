import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { adminUsersApi } from '../features/admin-users/api';
import { ApiError } from '../services/http-client';
import { AuthProvider } from '../features/auth';
import { mockDb } from '../test/mock-db';
import { UserManagementPage } from './UserManagementPage';

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{`${location.pathname}${location.search}`}</output>;
}

function renderAt(path = '/admin/users') {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin/users" element={<UserManagementPage />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AuthProvider>,
  );
  return userEvent.setup();
}

const TOTAL = () => mockDb.listAccounts().length;
const bodyRows = () => within(screen.getByRole('table', { name: 'Danh sách người dùng' })).getAllByRole('row').slice(1);
const rowOf = (name: RegExp) => screen.getByRole('row', { name });
/**
 * Ô tìm kiếm chờ 300ms sau phím cuối rồi mới lọc. Chạy riêng mất khoảng 2 giây. Khi máy bận (cả bộ test chạy song song,
 * cùng lúc với build hay test BE) đã đo được setTimeout 300ms chạy trễ tới 5,6 giây, nên chờ rộng tay
 * (cả mức chờ tìm phần tử lẫn thời gian tối đa mỗi test).
 */
const AFTER_DEBOUNCE = { timeout: 15_000 };

describe('UserManagementPage', { timeout: 30_000 }, () => {
  afterEach(() => vi.restoreAllMocks());
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-admin');
  });

  it('hiện 10 người dùng đầu tiên và tổng số', async () => {
    renderAt();
    expect(await screen.findByText(`Hiển thị 1 - 10 trong tổng số ${TOTAL()} người dùng`)).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(10);
  });

  it('thống kê đầu trang lấy từ dữ liệu mock', async () => {
    renderAt();
    expect(await screen.findByText('3,482')).toBeInTheDocument();
    expect(screen.getByText('Tổng người dùng')).toBeInTheDocument();
  });

  it('tìm theo MSSV lọc bảng và về trang 1', async () => {
    const user = renderAt();
    await screen.findByText(/Hiển thị 1 - 10/);
    await user.click(screen.getByRole('button', { name: 'Trang 2' }));
    expect(await screen.findByText(/Hiển thị 11 - 20/)).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Tìm kiếm người dùng' }), '21110782');
    expect(await screen.findByRole('row', { name: /Minh Tuấn/ }, AFTER_DEBOUNCE)).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(1);
    expect(screen.getByTestId('location')).toHaveTextContent('search=21110782');
    expect(screen.getByTestId('location')).not.toHaveTextContent('page=2');
  });

  it('dừng gõ giữa hai từ không làm mất dấu cách', async () => {
    const user = renderAt();
    await screen.findByText(/Hiển thị 1 - 10/);
    const box = screen.getByRole('searchbox', { name: 'Tìm kiếm người dùng' });
    await user.type(box, 'Minh ');
    await act(() => new Promise((resolve) => setTimeout(resolve, 500)));
    await user.type(box, 'Tuấn');
    expect(box).toHaveValue('Minh Tuấn');
    const query = new URLSearchParams({ search: 'Minh Tuấn' });
    await waitFor(() => {
      expect(screen.getByTestId('location')).toHaveTextContent(`/admin/users?${query}`);
      expect(rowOf(/Minh Tuấn/)).toBeInTheDocument();
    }, AFTER_DEBOUNCE);
  });

  it('bấm vào hàng mở ngăn chi tiết, bấm ô chọn thì không', async () => {
    const user = renderAt('/admin/users?search=21110782');
    const row = await screen.findByRole('row', { name: /Minh Tuấn/ });
    await user.click(within(row).getByRole('checkbox'));
    expect(screen.getByTestId('location')).not.toHaveTextContent('user=');
    await user.click(within(row).getByText('Khoa CNTT - CNPM CLC'));
    expect(screen.getByTestId('location')).toHaveTextContent('user=u-minh-tuan');
  });

  it('lọc Đã khóa chỉ hiện tài khoản bị khóa', async () => {
    const user = renderAt();
    await screen.findByText(/Hiển thị 1 - 10/);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Lọc theo trạng thái' }), 'BANNED');
    await screen.findByText(/trong tổng số \d+ người dùng/);
    for (const row of bodyRows()) expect(within(row).getByText('Đã khóa')).toBeInTheDocument();
  });

  it('mở trang với bộ lọc trên URL thì giữ bộ lọc', async () => {
    renderAt('/admin/users?status=BANNED');
    await screen.findByText(/trong tổng số \d+ người dùng/);
    expect(screen.getByRole('combobox', { name: 'Lọc theo trạng thái' })).toHaveValue('BANNED');
    for (const row of bodyRows()) expect(within(row).getByText('Đã khóa')).toBeInTheDocument();
  });

  it('đổi số hàng mỗi trang', async () => {
    const user = renderAt();
    await screen.findByText(/Hiển thị 1 - 10/);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Hàng trên trang' }), '20');
    expect(await screen.findByText(/Hiển thị 1 - 20/)).toBeInTheDocument();
    expect(bodyRows()).toHaveLength(20);
  });

  it('khóa tài khoản qua hộp thoại xác nhận cập nhật trạng thái hàng', async () => {
    const user = renderAt('/admin/users?search=21110782');
    await screen.findByRole('row', { name: /Minh Tuấn/ });
    await user.click(screen.getByRole('button', { name: 'Khóa tài khoản Minh Tuấn' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/Minh Tuấn/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Khóa tài khoản' }));

    expect(await within(rowOf(/Minh Tuấn/)).findByText('Đã khóa')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mở khóa tài khoản Minh Tuấn' })).toBeInTheDocument();
  });


  async function confirmBan() {
    await userEvent.click(await screen.findByRole('button', { name: 'Khóa tài khoản Minh Tuấn' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Khóa tài khoản' }));
  }

  const filteredPath = '/admin/users?search=21110782&role=USER&status=ACTIVE&university=hcmute&limit=20';
  const filteredQuery = { search: '21110782', role: 'USER', status: 'ACTIVE', universityId: 'hcmute', limit: 20 } as const;
  const emptyPage = (page: number) => ({ items: [], pagination: { page, limit: 20, total: 0, totalPages: 0 } });

  it('AC-F12-BAN-LIST-01 tải lại đúng bộ lọc và bỏ hàng vừa khóa', async () => {
    const list = vi.spyOn(adminUsersApi, 'listUsers');
    const user = renderAt(filteredPath);
    await user.click(await screen.findByRole('checkbox', { name: 'Chọn Minh Tuấn' }));
    expect(screen.getByText('Đã chọn: 1 tài khoản')).toBeInTheDocument();
    await confirmBan();

    expect(await screen.findByText('Không tìm thấy người dùng phù hợp')).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Minh Tuấn/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/Đã chọn:/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 }).parentElement).toHaveTextContent('0 tài khoản');
    const expectedQuery = { ...filteredQuery, page: 1 };
    expect(list.mock.calls.map(([query]) => query)).toEqual([expectedQuery, expectedQuery]);
  });

  it.each([0, 2])('AC-F12-BAN-LIST-02 điều chỉnh trang với %i trang còn lại', async (totalPages) => {
    const initial = await adminUsersApi.listUsers({ ...filteredQuery, universityId: '', role: 'USER', status: 'ACTIVE', page: 1 });
    const target = totalPages || 1;
    const result = { items: [], pagination: { page: 3, limit: 20, total: totalPages ? 40 : 0, totalPages } };
    const list = vi.spyOn(adminUsersApi, 'listUsers')
      .mockResolvedValueOnce({ ...initial, pagination: { page: 3, limit: 20, total: 41, totalPages: 3 } })
      .mockResolvedValueOnce(result)
      .mockResolvedValueOnce(totalPages ? { ...initial, pagination: { ...result.pagination, page: target } } : emptyPage(target));
    renderAt(filteredPath + '&page=3');
    await confirmBan();

    if (totalPages) await screen.findByText(/Hiển thị 21 - 40/);
    else await screen.findByText('Không tìm thấy người dùng phù hợp');
    await vi.waitFor(() => expect(list.mock.calls.map(([query]) => query)).toEqual([3, 3, target].map((page) => ({ ...filteredQuery, page }))));
    expect(screen.getByTestId('location')).not.toHaveTextContent('page=3');
  });

  it('AC-F12-BAN-LIST-03 giữ hàng và tổng khi PATCH lỗi', async () => {
    const list = vi.spyOn(adminUsersApi, 'listUsers');
    vi.spyOn(adminUsersApi, 'updateUserStatus').mockRejectedValueOnce(new ApiError(500, 'Không khóa được tài khoản.'));
    renderAt('/admin/users?search=21110782&status=ACTIVE');
    await confirmBan();

    expect(await screen.findByText('Không khóa được tài khoản.')).toBeInTheDocument();
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Hủy' }));
    expect(within(rowOf(/Minh Tuấn/)).getByText('Đang hoạt động')).toBeInTheDocument();
    expect(screen.getByText(/trong tổng số 1 người dùng/)).toBeInTheDocument();
    expect(list).toHaveBeenCalledTimes(1);
  });

  it('AC-F12-BAN-LIST-04 thử lại GET sau khi đã khóa mà không gửi lại PATCH', async () => {
    const initial = await adminUsersApi.listUsers({ page: 1, limit: 20, search: '21110782', role: '', status: 'ACTIVE', universityId: '' });
    const list = vi.spyOn(adminUsersApi, 'listUsers')
      .mockResolvedValueOnce(initial)
      .mockRejectedValueOnce(new ApiError(500, 'GET lỗi'))
      .mockResolvedValueOnce(emptyPage(1));
    const patch = vi.spyOn(adminUsersApi, 'updateUserStatus');
    const user = renderAt('/admin/users?search=21110782&status=ACTIVE&limit=20');
    await confirmBan();

    expect(await screen.findByText('Đã lưu thay đổi. Không tải lại được danh sách người dùng.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Không tìm thấy người dùng phù hợp')).toBeInTheDocument();
    expect(patch).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledTimes(3);
  });


  it('bỏ qua phản hồi GET cũ sau khi đổi bộ lọc', async () => {
    const initial = await adminUsersApi.listUsers({
      page: 1, limit: 20, search: '21110782', role: '', status: 'ACTIVE', universityId: '',
    });
    let finishOldRequest!: (page: typeof initial) => void;
    const oldRequest = new Promise<typeof initial>((resolve) => { finishOldRequest = resolve; });
    const list = vi.spyOn(adminUsersApi, 'listUsers')
      .mockResolvedValueOnce(initial)
      .mockReturnValueOnce(oldRequest)
      .mockResolvedValueOnce({ ...initial, items: initial.items.map((user) => ({ ...user, status: 'BANNED' })) });
    const user = renderAt('/admin/users?search=21110782&status=ACTIVE&limit=20');
    await confirmBan();
    await vi.waitFor(() => expect(list).toHaveBeenCalledTimes(2));

    await user.selectOptions(screen.getByRole('combobox', { name: 'Lọc theo trạng thái' }), 'BANNED');
    expect(await screen.findByRole('row', { name: /Minh Tuấn/ })).toHaveTextContent('Đã khóa');
    await act(async () => finishOldRequest(emptyPage(1)));

    expect(rowOf(/Minh Tuấn/)).toHaveTextContent('Đã khóa');
    expect(screen.getByTestId('location')).toHaveTextContent('status=BANNED');
    expect(list).toHaveBeenCalledTimes(3);
  });

  it('cấp quyền Quản trị viên từ menu Thêm thao tác', async () => {
    const user = renderAt('/admin/users?search=21110782');
    await screen.findByRole('row', { name: /Minh Tuấn/ });
    await user.click(screen.getByRole('button', { name: 'Thêm thao tác cho Minh Tuấn' }));
    await user.click(screen.getByRole('menuitem', { name: 'Cấp quyền Quản trị viên' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cấp quyền' }));

    expect(await screen.findByRole('row', { name: /Minh Tuấn.*Quản trị viên/ })).toBeInTheDocument();
    expect(mockDb.getAccount('u-minh-tuan')?.role).toBe('ADMIN');
  });

  it.each([
    { filter: 'status=ACTIVE', menu: 'Tạm khóa 7 ngày', confirm: 'Tạm khóa 7 ngày' },
    { filter: 'status=BANNED', menu: null, confirm: 'Mở khóa' },
    { filter: 'role=USER', menu: 'Cấp quyền Quản trị viên', confirm: 'Cấp quyền' },
  ])('$confirm tải lại danh sách theo bộ lọc $filter', async ({ filter, menu, confirm }) => {
    if (filter === 'status=BANNED') mockDb.updateAccount('u-minh-tuan', { status: 'BANNED' });
    const list = vi.spyOn(adminUsersApi, 'listUsers');
    const user = renderAt(`/admin/users?search=21110782&${filter}&limit=20`);
    expect(await screen.findByText(/trong tổng số 1 người dùng/)).toBeInTheDocument();
    if (menu) {
      await user.click(screen.getByRole('button', { name: 'Thêm thao tác cho Minh Tuấn' }));
      await user.click(screen.getByRole('menuitem', { name: menu }));
    } else {
      await user.click(screen.getByRole('button', { name: 'Mở khóa tài khoản Minh Tuấn' }));
    }
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: confirm }));

    expect(await screen.findByText('Không tìm thấy người dùng phù hợp')).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Minh Tuấn/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 }).parentElement).toHaveTextContent('0 tài khoản');
    expect(list).toHaveBeenCalledTimes(2);
    expect(list.mock.calls[1][0]).toEqual(list.mock.calls[0][0]);
  });

  it('hàng của chính admin không khóa và không đổi quyền được', async () => {
    renderAt('/admin/users?search=admin@unispace.vn');
    await screen.findByRole('row', { name: /Quản trị viên UniSpace/ });
    expect(screen.getByRole('button', { name: 'Khóa tài khoản Quản trị viên UniSpace' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Thêm thao tác cho Quản trị viên UniSpace' })).toBeDisabled();
  });

  it('không tìm thấy ai thì báo rỗng', async () => {
    renderAt('/admin/users?search=khong-co-ai-ten-nay');
    expect(await screen.findByText('Không tìm thấy người dùng phù hợp')).toBeInTheDocument();
  });

  it('không còn nút chỉ có giao diện ở đầu trang', async () => {
    renderAt();
    await screen.findByText(/Hiển thị 1 - 10/);
    for (const name of ['Thông báo hệ thống', 'Thêm người dùng']) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    }
  });

  it('AC-F12-16 lọc theo trường chỉ còn người của trường đó và ghi lên URL', async () => {
    const user = renderAt();
    await screen.findByText(/Hiển thị 1 - 10/);
    const school = screen.getByRole('combobox', { name: 'Lọc theo trường' });
    await within(school).findByRole('option', { name: /UIT/ });
    await user.selectOptions(school, 'uit');
    await vi.waitFor(() => expect(screen.getByTestId('location').textContent).toContain('university=uit'));
    await screen.findByText(/trong tổng số \d+ người dùng/);
    const expected = mockDb.listAccounts().filter((a) => a.profile.university?.id === 'uit').length;
    expect(expected).toBeGreaterThan(0);
    expect(screen.getByText(new RegExp(`trong tổng số ${expected} người dùng`))).toBeInTheDocument();
  });

  it('AC-F12-16 tạm khóa 7 ngày từ menu Thêm thao tác', async () => {
    const user = renderAt('/admin/users?search=21110782');
    await screen.findByRole('row', { name: /Minh Tuấn/ });
    await user.click(screen.getByRole('button', { name: 'Thêm thao tác cho Minh Tuấn' }));
    await user.click(screen.getByRole('menuitem', { name: 'Tạm khóa 7 ngày' }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(/không đăng nhập được tới/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Tạm khóa 7 ngày' }));

    expect(await screen.findByRole('row', { name: /Minh Tuấn.*Tạm khóa/ })).toBeInTheDocument();
    expect(within(rowOf(/Minh Tuấn/)).getByText(/^Đến \d{2}\/\d{2}\/\d{4}/)).toBeInTheDocument();
    expect(mockDb.getAccount('u-minh-tuan')?.status).toBe('BANNED');
  });

  it.each([0, 1, 2])('AC-F12-16 tạm khóa hàng loạt dưới bộ lọc Đang hoạt động với %i lỗi', async (failed) => {
    // Bảng xếp tài khoản mới tạo trước, cũng là thứ tự xử lý PATCH.
    const names = ['Lê Văn T.', 'Minh Tuấn'];
    const list = vi.spyOn(adminUsersApi, 'listUsers');
    const patch = vi.spyOn(adminUsersApi, 'updateUserStatus');
    for (let index = 0; index < failed; index += 1) {
      patch.mockRejectedValueOnce(new ApiError(500, 'Không tạm khóa được tài khoản.'));
    }
    const total = mockDb.listAccounts().filter(
      (account) => account.status === 'ACTIVE' && account.profile.university?.id === 'hcmute',
    ).length;
    const user = renderAt('/admin/users?status=ACTIVE&university=hcmute&limit=50');
    expect(await screen.findByText(`Hiển thị 1 - ${total} trong tổng số ${total} người dùng`)).toBeInTheDocument();
    for (const name of [...names, 'Quản trị viên UniSpace']) {
      await user.click(screen.getByRole('checkbox', { name: `Chọn ${name}` }));
    }
    expect(screen.getByText('Đã chọn: 3 tài khoản')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Khóa tạm thời 7 ngày' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Tạm khóa 7 ngày' }));

    const done = names.length - failed;
    const remaining = total - done;
    const result = `Đã tạm khóa ${done} tài khoản, bỏ qua 1 (tài khoản của bạn)`;
    expect(await screen.findByText(failed ? `${result}, ${failed} lỗi, thử lại sau.` : `${result}.`)).toBeInTheDocument();
    expect(await screen.findByText(`Hiển thị 1 - ${remaining} trong tổng số ${remaining} người dùng`)).toBeInTheDocument();
    expect(screen.queryByText(/Đã chọn:/)).not.toBeInTheDocument();
    expect(patch.mock.calls).toEqual([['u-le-van-t', 'BANNED', 7], ['u-minh-tuan', 'BANNED', 7]]);
    const visibleTargets = names.filter((name) => screen.queryByRole('checkbox', { name: `Chọn ${name}` }));
    expect(visibleTargets).toEqual(names.slice(0, failed));
    expect(list).toHaveBeenCalledTimes(done ? 2 : 1);
    if (done) {
      expect(list.mock.calls[1][0]).toEqual(list.mock.calls[0][0]);
      expect(list.mock.invocationCallOrder[1]).toBeGreaterThan(patch.mock.invocationCallOrder[1]);
    }
  });

  it('giữ báo cáo tạm khóa hàng loạt khi trang cuối không còn kết quả', async () => {
    const query = { search: '', role: '', status: 'ACTIVE', universityId: '', limit: 20 } as const;
    const first = await adminUsersApi.listUsers({ ...query, page: 1 });
    const last = await adminUsersApi.listUsers({ ...query, page: 2 });
    const target = last.items[0];
    const remaining = { limit: 20, total: 20, totalPages: 1 };
    const list = vi.spyOn(adminUsersApi, 'listUsers')
      .mockResolvedValueOnce({ items: [target], pagination: { page: 2, limit: 20, total: 21, totalPages: 2 } })
      .mockResolvedValueOnce({ items: [], pagination: { ...remaining, page: 2 } })
      .mockResolvedValueOnce({ items: first.items, pagination: { ...remaining, page: 1 } });
    const patch = vi.spyOn(adminUsersApi, 'updateUserStatus');
    const user = renderAt('/admin/users?status=ACTIVE&limit=20&page=2');
    await user.click(await screen.findByRole('checkbox', { name: `Chọn ${target.fullName}` }));
    await user.click(screen.getByRole('button', { name: 'Khóa tạm thời 7 ngày' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Tạm khóa 7 ngày' }));

    expect(await screen.findByText('Hiển thị 1 - 20 trong tổng số 20 người dùng')).toBeInTheDocument();
    expect(screen.getByText('Đã tạm khóa 1 tài khoản.')).toBeInTheDocument();
    expect(list.mock.calls.map(([request]) => request)).toEqual([2, 2, 1].map((page) => ({ ...query, page })));
    expect(patch.mock.calls).toEqual([[target.id, 'BANNED', 7]]);
  });

  it('AC-F12-16 Xuất CSV tải tệp có đủ người khớp bộ lọc', async () => {
    let blob: Blob | null = null;
    const create = vi.fn((value: Blob) => {
      blob = value;
      return 'blob:csv';
    });
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    const user = renderAt('/admin/users?status=BANNED');
    await screen.findByText(/trong tổng số \d+ người dùng/);
    await user.click(screen.getByRole('button', { name: 'Xuất CSV' }));
    await vi.waitFor(() => expect(click).toHaveBeenCalled());

    const text = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.readAsText(blob as unknown as Blob);
    });
    const lines = text.replace('\uFEFF', '').split('\r\n');
    expect(lines[0]).toBe('Họ tên,Email,MSSV,Trường,Vai trò,Trạng thái,Khóa đến,Ngày tạo');
    const banned = mockDb.listAccounts().filter((a) => a.status === 'BANNED').length;
    expect(lines).toHaveLength(banned + 1);
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('chọn tất cả trên trang rồi bỏ chọn khi sang trang khác', async () => {
    const user = renderAt();
    await screen.findByText(/Hiển thị 1 - 10/);
    await user.click(screen.getByRole('checkbox', { name: 'Chọn tất cả trên trang' }));
    expect(screen.getByText('Đã chọn: 10 tài khoản')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Trang 2' }));
    await screen.findByText(/Hiển thị 11 - 20/);
    expect(screen.queryByText(/Đã chọn:/)).not.toBeInTheDocument();
  });
});
