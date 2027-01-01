import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, GuestOnly } from '../features/auth';
import * as mockAuthApi from '../features/auth/api/auth-api.mock';
import { mockDb } from '../test/mock-db';
import { mockSchool } from '../test/mock-school';
import { RegisterPage } from './RegisterPage';

function renderPage() {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/register']}>
        <Routes>
          <Route element={<GuestOnly />}>
            <Route path="/register" element={<RegisterPage />} />
          </Route>
          <Route path="*" element={<p>Bước chọn ngành</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return userEvent.setup();
}

const emailBox = () => screen.getByRole('textbox', { name: /Email trường/ });

async function fillForm(user: ReturnType<typeof userEvent.setup>, email: string) {
  await user.type(await screen.findByRole('textbox', { name: /Họ và tên/ }), 'Nguyễn Văn An');
  await user.type(emailBox(), email);
  await user.type(screen.getByLabelText(/^Mật khẩu/), 'matkhau123');
  await user.type(screen.getByLabelText(/^Xác nhận mật khẩu/), 'matkhau123');
  await user.click(screen.getByRole('checkbox'));
}

const typeCode = async (user: ReturnType<typeof userEvent.setup>, code: string) => {
  await user.click(screen.getByLabelText('Chữ số thứ 1'));
  await user.keyboard(code);
  await user.click(screen.getByRole('button', { name: 'Xác nhận' }));
};

describe('Đăng ký bằng email trường (F14b)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  });

  it('AC-F14b-01, 16: không hỏi MSSV, nhận ra trường từ đuôi email, nhập đúng mã thì có tài khoản đã xác minh', async () => {
    const user = renderPage();
    await fillForm(user, '22520001@gm.uit.edu.vn');
    expect(await screen.findByText(/Công nghệ Thông tin.*\(UIT\)/)).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Mã số SV|MSSV/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    expect(await screen.findByRole('heading', { name: 'Nhập mã xác minh' })).toBeInTheDocument();
    expect(screen.getByText('2***@gm.uit.edu.vn')).toBeInTheDocument();
    expect(mockDb.findUserByEmail('22520001@gm.uit.edu.vn')).toBeNull();

    await typeCode(user, '000000');
    expect(await screen.findByRole('alert')).toHaveTextContent('Mã không đúng. Còn 4 lần thử.');

    await typeCode(user, mockAuthApi.MOCK_SIGNUP_CODE);
    expect(await screen.findByText('Bước chọn ngành')).toBeInTheDocument();
    const created = mockDb.findUserByEmail('22520001@gm.uit.edu.vn');
    expect(mockDb.getProfile(created!.id)?.university?.id).toBe('uit');
    expect(mockDb.getProfile(created!.id)?.studentId).toBe('22520001');
    expect(mockSchool.isVerified(created!.id, 'uit')).toBe(true);
  });

  it('AC-F14b-02: email ngoài trường thì báo lỗi kèm danh sách trường, không sang bước nhập mã', async () => {
    const user = renderPage();
    await fillForm(user, 'an@gmail.com');
    expect(await screen.findByText('Chỉ nhận email sinh viên của các trường được hỗ trợ.')).toBeInTheDocument();
    expect(screen.getByText('@gm.uit.edu.vn')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    expect(emailBox()).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('heading', { name: 'Nhập mã xác minh' })).not.toBeInTheDocument();
  });

  it('dùng email khác thì quay lại form, các ô đã điền vẫn còn', async () => {
    const user = renderPage();
    await fillForm(user, '22520001@gm.uit.edu.vn');
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    await user.click(await screen.findByRole('button', { name: 'Dùng email khác' }));
    expect(emailBox()).toHaveValue('22520001@gm.uit.edu.vn');
    expect(screen.getByRole('textbox', { name: /Họ và tên/ })).toHaveValue('Nguyễn Văn An');
  });

  it('vừa gửi mã thì phải chờ mới gửi lại được', async () => {
    const user = renderPage();
    await fillForm(user, '22520001@gm.uit.edu.vn');
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    expect(await screen.findByRole('button', { name: /Gửi lại mã \(\d+s\)/ })).toBeDisabled();
  });
});
