import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
import { mockDb } from '../test/mock-db';
import { mockSchool } from '../test/mock-school';
import { CommunityPage } from './CommunityPage';
import { SchoolVerificationPage } from './SchoolVerificationPage';

function renderAt(path: string) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/profile/verify-school" element={<SchoolVerificationPage />} />
          <Route path="/communities/:roomId" element={<CommunityPage />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return { user: userEvent.setup() };
}

/** Sinh viên Demo (HCMUTE) là tài khoản mẫu: mặc định đã xác minh; gỡ đi để thử luồng từ đầu. */
function unverifyDemo() {
  mockSchool.update((store) => mockSchool.remove(store, 'u-demo'));
}

async function typeCode(user: ReturnType<typeof userEvent.setup>, code: string) {
  const first = screen.getAllByRole('textbox').find((el) => el.getAttribute('inputmode') === 'numeric') ?? screen.getAllByRole('textbox')[0];
  await user.click(first);
  await user.paste(code);
}

describe('F14 — xác minh trường', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    localStorage.clear();
    mockDb.session.start('u-demo');
  });

  it('AC-F14-01: nhập email trường, nhập sai rồi đúng mã thì đã xác minh', async () => {
    unverifyDemo();
    const success = vi.spyOn(toast, 'success');
    const { user } = renderAt('/profile/verify-school');

    expect(await screen.findByRole('heading', { name: 'Xác minh bạn là sinh viên HCMUTE' })).toBeInTheDocument();
    const email = screen.getByLabelText(/Email trường/);
    await user.type(email, 'demo@gmail.com');
    await user.click(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    expect(await screen.findByText('Dùng email trường có đuôi @student.hcmute.edu.vn.')).toBeInTheDocument();

    await user.clear(email);
    await user.type(email, 'demo@student.hcmute.edu.vn');
    await user.click(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    expect(await screen.findByRole('heading', { name: 'Nhập mã xác minh' })).toBeInTheDocument();
    expect(screen.getByText('d***@student.hcmute.edu.vn')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Gửi lại mã \(\d+s\)/ })).toBeDisabled();

    await typeCode(user, '000000');
    await user.click(screen.getByRole('button', { name: 'Xác minh' }));
    expect(await screen.findByText('Mã không đúng. Còn 4 lần thử.')).toBeInTheDocument();

    await typeCode(user, '123456');
    await user.click(screen.getByRole('button', { name: 'Xác minh' }));
    expect(await screen.findByRole('heading', { name: 'Bạn đã xác minh là sinh viên HCMUTE' })).toBeInTheDocument();
    expect(success).toHaveBeenCalledWith('Đã xác minh bạn là sinh viên HCMUTE.');
  });

  it('gỡ xác minh có hỏi lại, xong thì quay về bước nhập email', async () => {
    const { user } = renderAt('/profile/verify-school');
    expect(await screen.findByRole('heading', { name: 'Bạn đã xác minh là sinh viên HCMUTE' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Gỡ xác minh' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Gỡ xác minh trường?' });
    await user.click(within(dialog).getByRole('button', { name: 'Gỡ xác minh' }));
    expect(await screen.findByRole('heading', { name: 'Xác minh bạn là sinh viên HCMUTE' })).toBeInTheDocument();
  });

  it('BR-F14-05: chưa xác minh thì cộng đồng nội bộ trường dẫn tới trang xác minh, xác minh xong quay lại tham gia được', async () => {
    unverifyDemo();
    const { user } = renderAt('/communities/sv-hcmute');

    expect(await screen.findByText(/chỉ dành cho sinh viên HCMUTE đã xác minh/)).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Xác minh trường để tham gia' }));

    await user.type(await screen.findByLabelText(/Email trường/), 'demo@student.hcmute.edu.vn');
    await user.click(screen.getByRole('button', { name: 'Gửi mã xác minh' }));
    await screen.findByRole('heading', { name: 'Nhập mã xác minh' });
    await typeCode(user, '123456');
    await user.click(screen.getByRole('button', { name: 'Xác minh' }));

    expect(await screen.findByRole('button', { name: 'Tham gia' })).toBeInTheDocument();
  });
});
