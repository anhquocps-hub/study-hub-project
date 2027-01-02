import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Navigate, Route, Routes } from 'react-router';
import { toast } from 'sonner';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../features/auth';
import { useProfile } from '../features/profiles';
import * as postsMock from '../features/posts/api/posts-api.mock';
import { mockDb } from '../test/mock-db';
import { MyProfilePage } from './MyProfilePage';
import { UserProfilePage } from './UserProfilePage';

/** Giống avatar trên header: dùng useProfile('me') riêng, phải đổi theo ngay khi đổi ảnh. */
function HeaderProbe() {
  const { state } = useProfile('me');
  return <output data-testid="header-avatar">{state.status === 'success' ? (state.data.avatarUrl ?? 'none') : ''}</output>;
}

function renderAt(path: string, options: Parameters<typeof userEvent.setup>[0] = {}) {
  render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <HeaderProbe />
        <Routes>
          <Route path="/profile/me" element={<MyProfilePage />} />
          <Route path="/users/:userId" element={<UserProfilePage />} />
          <Route path="/saved" element={<Navigate to="/profile/me?tab=saved" replace />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
  return userEvent.setup(options);
}

const png = (name = 'mat.png', type = 'image/png') => new File([new Uint8Array(64)], name, { type });

/** jsdom không có canvas và không tải ảnh: giả lập phần trình duyệt làm. */
function stubBrowserImage() {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:anh'), revokeObjectURL: vi.fn() }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (callback) {
    callback(new Blob([new Uint8Array(32)], { type: 'image/webp' }));
  });
}

async function loadCropImage(dialog: HTMLElement) {
  const img = dialog.querySelector('img') as HTMLImageElement;
  Object.defineProperty(img, 'naturalWidth', { value: 800 });
  Object.defineProperty(img, 'naturalHeight', { value: 600 });
  fireEvent.load(img);
  await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Lưu ảnh' })).toBeEnabled());
}

describe('Hồ sơ: tab Bài viết / Đã lưu, đổi ảnh đại diện và ảnh bìa', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-demo');
    stubBrowserImage();
    vi.spyOn(toast, 'success');
    vi.spyOn(toast, 'error');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('AC-F02-11: hồ sơ của mình có tab Đã lưu; /saved mở thẳng tab đó', async () => {
    const post = (await postsMock.listPosts()).items[0];
    await postsMock.setSaved(post.id, true);
    renderAt('/saved');

    const saved = await screen.findByRole('tab', { name: 'Đã lưu' });
    expect(saved).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Chỉ mình bạn thấy danh sách này.')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(1);
  });

  it('AC-F02-11: hồ sơ người khác: có tab Bài viết của người đó, không có tab Đã lưu, không có nút đổi ảnh', async () => {
    const user = renderAt('/users/u-khac');
    await screen.findByRole('heading', { name: 'Lê Hoàng Yến Nhi' });
    expect(screen.queryByRole('tab', { name: 'Đã lưu' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đổi ảnh đại diện' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đổi ảnh bìa' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Bài viết' }));
    const articles = await screen.findAllByRole('article');
    expect(articles.length).toBeGreaterThan(0);
    articles.forEach((article) => expect(within(article).getByRole('link', { name: 'Lê Hoàng Yến Nhi' })).toBeInTheDocument());
  });

  it('đổi tab bằng phím mũi tên', async () => {
    const user = renderAt('/profile/me');
    const about = await screen.findByRole('tab', { name: 'Giới thiệu' });
    about.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Bài viết' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Bài viết' })).toHaveFocus();
    await user.keyboard('{End}');
    expect(screen.getByRole('tab', { name: 'Đã lưu' })).toHaveFocus();
  });

  it('AC-F02-10: tải ảnh đại diện: chọn ảnh → cắt → lưu; avatar trên trang và header đổi ngay', async () => {
    const user = renderAt('/profile/me');
    await screen.findByRole('heading', { name: 'Sinh viên Demo' });
    expect(screen.getByTestId('header-avatar')).toHaveTextContent('none');

    // Ô chọn file thứ nhất của ảnh bìa, thứ hai của ảnh đại diện (theo thứ tự trên trang)
    const inputs = document.querySelectorAll<HTMLInputElement>('input[type=file]');
    await user.upload(inputs[1], png());
    const dialog = await screen.findByRole('dialog', { name: 'Cắt ảnh đại diện' });
    expect(within(dialog).getByRole('slider', { name: 'Phóng to' })).toBeInTheDocument();
    await loadCropImage(dialog);
    await user.click(within(dialog).getByRole('button', { name: 'Lưu ảnh' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã cập nhật ảnh đại diện.'));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByTestId('header-avatar')).toHaveTextContent(/^data:image\/webp/);
    expect(screen.getByRole('img', { name: 'Ảnh đại diện của Sinh viên Demo' })).toHaveAttribute(
      'src',
      expect.stringMatching(/^data:image\/webp/),
    );
  });

  it('đã có ảnh bìa: menu Gỡ ảnh, xác nhận thì quay về dải màu mặc định', async () => {
    const profilesMock = await import('../features/profiles/api/profile-api.mock');
    await profilesMock.setProfileImage('cover', new Blob([new Uint8Array(8)], { type: 'image/webp' }));
    const user = renderAt('/profile/me');
    await screen.findByRole('heading', { name: 'Sinh viên Demo' });
    expect(document.querySelector('img[src^="data:image/webp"]')).not.toBeNull();

    await user.click(screen.getByRole('button', { name: 'Đổi ảnh bìa' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Gỡ ảnh' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Gỡ ảnh bìa?' });
    await user.click(within(confirm).getByRole('button', { name: 'Gỡ ảnh' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã gỡ ảnh bìa.'));
    await waitFor(() => expect(document.querySelector('img[src^="data:image/webp"]')).toBeNull());
  });

  it('chọn ảnh GIF thì báo lỗi, không mở hộp thoại cắt', async () => {
    const user = renderAt('/profile/me', { applyAccept: false });
    await screen.findByRole('heading', { name: 'Sinh viên Demo' });
    const inputs = document.querySelectorAll<HTMLInputElement>('input[type=file]');
    await user.upload(inputs[1], png('dong.gif', 'image/gif'));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/Ảnh GIF không dùng được cho hồ sơ/)));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
