import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
import * as mockAuthApi from '../features/auth/api/auth-api.mock';
import { mockDb } from '../test/mock-db';
import { mockSchool } from '../test/mock-school';
import { CommunityPage } from './CommunityPage';
import { OnboardingPage } from './OnboardingPage';

function renderAt(path: string) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/communities/:roomId" element={<CommunityPage />} />
          <Route path="/" element={<p>Bảng tin</p>} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return userEvent.setup();
}

describe('Sau khi đăng ký bằng email trường (F14b)', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  });

  it('BR-F14b-11: trường hiện sẵn, không sửa được; chọn ngành là vào bảng tin', async () => {
    const { signupId } = await mockAuthApi.register({
      fullName: 'Nguyễn Văn An', email: 'an@gm.uit.edu.vn', studentId: '',
      password: 'matkhau123', confirmPassword: 'matkhau123', acceptTerms: true,
    });
    const me = await mockAuthApi.confirmSignup(signupId, mockAuthApi.MOCK_SIGNUP_CODE);

    const user = renderAt('/onboarding');
    const school = await screen.findByRole('textbox', { name: /Trường đại học/ });
    expect(await screen.findByDisplayValue(/\(UIT\)/)).toBe(school);
    expect(school).toHaveAttribute('readonly');
    await user.selectOptions(await screen.findByRole('combobox', { name: /Ngành học/ }), 'se');
    await user.click(screen.getByRole('button', { name: /Hoàn tất/ }));
    expect(await screen.findByText('Bảng tin')).toBeInTheDocument();
    expect(mockDb.getProfile(me.id)).toMatchObject({ university: { id: 'uit' }, major: { id: 'se' } });
  });

  it('BR-F14-05: tài khoản cũ chưa xác minh trường thì không vào được cộng đồng nội bộ trường', async () => {
    mockSchool.update((store) => mockSchool.remove(store, 'u-demo'));
    mockDb.session.start('u-demo');
    renderAt('/communities/sv-hcmute');
    expect(await screen.findByText(/chỉ dành cho sinh viên HCMUTE đã xác minh/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tài khoản chưa xác minh trường' })).toBeDisabled();
  });
});
