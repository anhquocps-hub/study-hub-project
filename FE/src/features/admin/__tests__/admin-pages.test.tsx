import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../auth';
import { AdminLayout } from '../../../components/layout/AdminLayout';
import { mockDb } from '../../../test/mock-db';
import { mockModeration } from '../../../test/mock-moderation';
import { AdminDashboard } from '../components/AdminDashboard';
import { CommunityManager } from '../components/CommunityManager';
import { PostModeration } from '../components/PostModeration';
import { ReportQueue } from '../components/ReportQueue';

function renderAt(path: string) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<AdminLayout />}>
            <Route path="/admin/overview" element={<AdminDashboard />} />
            <Route path="/admin/reports" element={<ReportQueue />} />
            <Route path="/admin/posts" element={<PostModeration />} />
            <Route path="/admin/communities" element={<CommunityManager />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return userEvent.setup();
}

/** Nút xác nhận trong ConfirmDialog đang mở. */
const confirmIn = async (name: string) => within(await screen.findByRole('alertdialog')).getByRole('button', { name });

const rows = (table: string) => within(screen.getByRole('table', { name: table })).getAllByRole('row').slice(1);

describe('Khu quản trị F12', { timeout: 20_000 }, () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-admin');
    mockModeration.reset();
  });

  it('AC-F12-04 tổng quan hiện số liệu và lối tắt việc cần làm', async () => {
    renderAt('/admin/overview');
    const grid = await screen.findByRole('region', { name: 'Số liệu hệ thống' });
    expect(within(grid).getByText('Báo cáo chờ xử lý')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Số bài đăng theo ngày' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Cộng đồng chờ duyệt/ })).toHaveAttribute('href', '/admin/communities?status=PENDING_APPROVAL');
  });

  it('AC-F12-04 thanh điều hướng có đủ 5 mục và số đếm lấy từ thống kê', async () => {
    renderAt('/admin/overview');
    expect(await screen.findByLabelText('3 báo cáo đang mở')).toBeInTheDocument();
    expect(screen.getByLabelText('1 cộng đồng chờ duyệt')).toBeInTheDocument();
    const nav = screen.getByRole('complementary', { name: 'Điều hướng quản trị' });
    for (const href of ['/admin/overview', '/admin/communities', '/admin/users', '/admin/posts', '/admin/reports']) {
      expect(within(nav).getAllByRole('link').some((link) => link.getAttribute('href') === href)).toBe(true);
    }
  });

  it('AC-F12-06 xử lý báo cáo gỡ bài đóng mọi báo cáo mở của cùng bài', async () => {
    const user = renderAt('/admin/reports');
    await screen.findByRole('table', { name: 'Danh sách báo cáo' });
    expect(rows('Danh sách báo cáo')).toHaveLength(3);

    await user.click(screen.getAllByRole('button', { name: /Xem báo cáo: BÁN ĐỀ THI/ })[0]!);
    const detail = await screen.findByRole('complementary', { name: /BÁN ĐỀ THI/ });
    expect(within(detail).getByText('2 báo cáo cho nội dung này')).toBeInTheDocument();
    await user.click(within(detail).getByRole('radio', { name: 'Gỡ nội dung' }));
    await user.click(within(detail).getByRole('button', { name: 'Xử lý' }));
    await user.click(await confirmIn('Gỡ nội dung'));

    await vi.waitFor(() => expect(rows('Danh sách báo cáo')).toHaveLength(1));
    expect(mockModeration.posts.find((p) => p.id === 'p-spam')?.removedAt).not.toBeNull();
    expect(mockModeration.reports.filter((r) => r.targetId === 'p-spam').every((r) => r.status === 'RESOLVED')).toBe(true);
  });

  it('AC-F12-07 bác bỏ chỉ đóng một báo cáo, nội dung giữ nguyên', async () => {
    const user = renderAt('/admin/reports?report=r-3');
    const detail = await screen.findByRole('complementary', { name: /Shop Tài Liệu/ });
    await user.click(within(detail).getByRole('button', { name: 'Bác bỏ' }));
    await user.click(await confirmIn('Bác bỏ'));
    await vi.waitFor(() => expect(mockModeration.reports.find((r) => r.id === 'r-3')?.status).toBe('REJECTED'));
    expect(mockModeration.reports.find((r) => r.id === 'r-1')?.status).toBe('PENDING');
  });

  it('AC-F12-08 gỡ bài cần xác nhận, rồi khôi phục được', async () => {
    const user = renderAt('/admin/posts');
    await user.click(await screen.findByRole('button', { name: 'Gỡ bài của Minh Tuấn' }));
    await user.click(await confirmIn('Gỡ bài'));
    await vi.waitFor(() => expect(mockModeration.posts.find((p) => p.id === 'p-sql')?.removedAt).not.toBeNull());

    const row = screen.getAllByRole('row').find((r) => within(r).queryByText(/Chuẩn hóa 3NF/))!;
    await user.click(within(row).getByRole('button', { name: /Khôi phục/ }));
    await vi.waitFor(() => expect(mockModeration.posts.find((p) => p.id === 'p-sql')?.removedAt).toBeNull());
  });

  it('AC-F12-09 lọc "Chỉ bài đang bị báo cáo"', async () => {
    renderAt('/admin/posts?reported=true');
    await screen.findByRole('table', { name: 'Danh sách bài viết' });
    expect(rows('Danh sách bài viết')).toHaveLength(1);
    expect(screen.getByText(/BÁN ĐỀ THI CUỐI KỲ/)).toBeInTheDocument();
  });

  it('AC-F12-10 duyệt cộng đồng chờ duyệt', async () => {
    const user = renderAt('/admin/communities?status=PENDING_APPROVAL');
    await user.click(await screen.findByRole('button', { name: 'Duyệt Sinh viên HCMUS' }));
    await user.click(await confirmIn('Duyệt'));
    await vi.waitFor(() => expect(mockModeration.communities.find((c) => c.id === 'cm-ctf')?.status).toBe('ACTIVE'));
    expect(await screen.findByText('Không có cộng đồng nào chờ duyệt')).toBeInTheDocument();
  });

  it('US-F15-02 đổi chủ cộng đồng: tìm thành viên, chọn, danh sách hiện chủ mới', async () => {
    const user = renderAt('/admin/communities');
    await user.click(await screen.findByRole('button', { name: 'Đổi chủ Web Development Việt Nam' }));
    const dialog = await screen.findByRole('dialog', { name: 'Đổi chủ “Web Development Việt Nam”' });
    expect(await within(dialog).findByRole('radio', { name: /Quản trị viên/ })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Chuyển quyền' })).toBeDisabled();

    await user.type(within(dialog).getByRole('searchbox', { name: 'Tìm thành viên theo tên' }), 'lan');
    await vi.waitFor(() => expect(within(dialog).queryByRole('radio', { name: /Minh Tuấn/ })).not.toBeInTheDocument());
    await user.click(await within(dialog).findByRole('radio', { name: /Nguyễn Thị Lan/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Chuyển quyền cho Nguyễn Thị Lan' }));
    expect(await screen.findByText('Chủ hiện tại: Nguyễn Thị Lan')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Cộng đồng đã lưu trữ không có nút đổi chủ
    expect(screen.queryByRole('button', { name: 'Đổi chủ CLB Guitar 2023' })).not.toBeInTheDocument();
  });
});
