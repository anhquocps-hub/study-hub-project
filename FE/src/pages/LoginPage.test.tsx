import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
import { mockDb } from '../test/mock-db';
import { LoginPage } from './LoginPage';

function LocationProbe() {
  return <output data-testid="location">{useLocation().pathname}</output>;
}

function renderLogin() {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/login']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
        </Routes>
        <LocationProbe />
      </MemoryRouter>
    </AuthProvider>,
  );
  return userEvent.setup();
}

describe('LoginPage', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  });

  it('có link Quên mật khẩu? tới /forgot-password', () => {
    renderLogin();
    expect(screen.getByRole('link', { name: 'Quên mật khẩu?' })).toHaveAttribute('href', '/forgot-password');
  });

  it('không còn khối SSO trường giả lập (BE chưa hỗ trợ)', () => {
    renderLogin();
    expect(screen.queryByRole('button', { name: /Email Sinh viên trường/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/HOẶC TIẾP TỤC VỚI EMAIL/)).not.toBeInTheDocument();
  });

  it('không hiện control giả: ô Ghi nhớ đăng nhập, dòng cam kết bảo mật', () => {
    renderLogin();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    expect(screen.queryByText(/Bộ GD&ĐT/)).not.toBeInTheDocument();
  });

  it('BR-F01-11: sai mật khẩu nhiều lần thì báo số lần còn lại, rồi báo tạm khóa', async () => {
    const user = renderLogin();
    const email = screen.getByLabelText(/Email sinh viên/);
    const password = screen.getByLabelText(/Mật khẩu/);
    await user.type(email, 'khong-co@unispace.vn');
    for (let i = 1; i <= 5; i++) {
      await user.clear(password);
      await user.type(password, `sai-${i}`);
      await user.click(screen.getByRole('button', { name: /^Đăng nhập/ }));
      if (i === 3) expect(await screen.findByText(/Còn 2 lần thử/)).toBeInTheDocument();
    }
    expect(await screen.findByText(/nhập sai quá nhiều lần.*15 phút/)).toBeInTheDocument();
  });
});
