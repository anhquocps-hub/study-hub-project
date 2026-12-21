import { render, screen, within } from '@testing-library/react';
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
});
