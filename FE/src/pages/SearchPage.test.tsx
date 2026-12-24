import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
import { mockDb } from '../test/mock-db';
import { SearchPage } from './SearchPage';

function renderAt(path: string) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/search" element={<SearchPage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('SearchPage', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-demo');
  });

  it('tab Nhóm: thành viên vào Space, người ngoài mở bài tuyển để xin vào', async () => {
    renderAt('/search?tab=groups');
    const member = await screen.findByRole('article', { name: /Expense Tracker/ });
    expect(within(member).getByRole('link', { name: /Vào nhóm/ })).toHaveAttribute('href', '/spaces/expense-tracker');

    const outsider = screen.getByRole('article', { name: /NCKH Computer Vision/ });
    expect(within(outsider).getByRole('link', { name: 'Xem và xin vào' })).toHaveAttribute('href', '/posts/post-cv-research');

    const full = screen.getByRole('article', { name: /Nhóm đồ án Web SE302.N01/ });
    expect(within(full).getByRole('link', { name: 'Xem bài tuyển' })).toBeInTheDocument();
    expect(within(full).getByText('Không nhận thêm thành viên')).toBeInTheDocument();
  });

  it('tab Người không lọc theo vai trò: báo bộ lọc không áp dụng', async () => {
    renderAt('/search?tab=people&role=FRONTEND&skill=React');
    expect(await screen.findByText('1 bộ lọc không áp dụng cho tab Người')).toBeInTheDocument();
    // Vẫn lọc theo kỹ năng: chỉ người có React
    expect(await screen.findByRole('article', { name: /Đỗ Quang Khải/ })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: /Trần Quốc Bảo/ })).not.toBeInTheDocument();
  });

  it('hiện số kết quả của cả 4 tab', async () => {
    renderAt('/search?q=react');
    const tabs = await screen.findAllByRole('tab');
    expect(tabs).toHaveLength(4);
    await screen.findByRole('tab', { name: /Người\s*\d+/ });
    for (const tab of screen.getAllByRole('tab')) expect(tab.textContent).toMatch(/\d+$/);
  });

  it('số trên 4 tab không đổi khi chuyển tab với bộ lọc chỉ áp dụng cho một số tab', async () => {
    const user = userEvent.setup();
    renderAt('/search?role=BACKEND');
    const countsText = () => screen.getAllByRole('tab').map((tab) => tab.querySelector('span')?.firstChild?.textContent);
    await screen.findByRole('tab', { name: /Người\s*\d+/ });
    await waitFor(() => expect(screen.queryByRole('status', { name: 'Đang tìm kiếm' })).not.toBeInTheDocument());
    const before = countsText();

    for (const name of ['Người', 'Cộng đồng', 'Nhóm', 'Bài viết']) {
      await user.click(screen.getByRole('tab', { name: new RegExp(`^${name}`) }));
      await waitFor(() => expect(screen.queryByRole('status', { name: 'Đang tìm kiếm' })).not.toBeInTheDocument());
      expect(countsText()).toEqual(before);
    }
  });

  it('tab không dùng bộ lọc đang chọn: số đánh dấu "không lọc theo"', async () => {
    renderAt('/search?role=BACKEND');
    expect(await screen.findByRole('tab', { name: /Người\s*\d+ \(không lọc theo Vai trò\)/ })).toHaveAttribute(
      'title',
      'Số người không lọc theo Vai trò',
    );
    // Tab Bài viết / Nhóm có lọc theo vai trò: không có ghi chú
    expect(screen.getByRole('tab', { name: /^Bài viết\s*\d+$/ })).not.toHaveAttribute('title');
    expect(screen.getByRole('tab', { name: /^Nhóm\s*\d+$/ })).not.toHaveAttribute('title');
  });
});
