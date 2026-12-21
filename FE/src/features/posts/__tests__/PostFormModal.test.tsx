import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import { PostFormModal } from '../components/PostFormModal';
import type { PostInput } from '../model/post-schemas';

const AUTHOR = { fullName: 'Sinh viên Demo', avatarUrl: null, university: 'HCMUTE', universityName: 'ĐH Sư phạm Kỹ thuật TP.HCM' };

function renderForm() {
  const onSubmit = vi.fn<(input: PostInput) => Promise<void>>().mockResolvedValue(undefined);
  render(<PostFormModal post={null} author={AUTHOR} onSubmit={onSubmit} onClose={() => {}} />);
  return { onSubmit, user: userEvent.setup({ applyAccept: false }) };
}

const png = (name: string, bytes = 1024) => new File([new Uint8Array(bytes)], name, { type: 'image/png' });

describe('PostFormModal — đính kèm', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-demo');
  });

  it('chọn ảnh và file thì tải lên ngay, gỡ được, rồi gửi kèm id khi đăng', async () => {
    const { onSubmit, user } = renderForm();
    await user.selectOptions(screen.getByLabelText('Loại bài viết'), 'GENERAL');
    await user.type(screen.getByLabelText('Nội dung bài viết'), 'Chia sẻ sơ đồ ERD cho đồ án');
    await user.upload(screen.getByTestId('attach-image'), [png('erd.png'), png('bo-sung.png')]);
    await user.upload(
      screen.getByTestId('attach-file'),
      new File(['%PDF'], 'bao-cao.pdf', { type: 'application/pdf' }),
    );

    const list = await screen.findByRole('list', { name: 'Tệp đính kèm đã chọn' });
    await waitFor(() => expect(within(list).queryByText('Đang tải…')).not.toBeInTheDocument());
    expect(within(list).getByText('bao-cao.pdf')).toBeInTheDocument();

    await user.click(within(list).getByRole('button', { name: 'Gỡ bo-sung.png' }));
    await user.click(screen.getByRole('button', { name: 'Đăng' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].attachmentIds).toHaveLength(2);
  });

  it('báo lỗi khi chọn quá 4 ảnh hoặc ảnh quá 5 MB', async () => {
    const { user } = renderForm();
    await user.upload(screen.getByTestId('attach-image'), [1, 2, 3, 4, 5].map((n) => png(`anh-${n}.png`)));
    expect(screen.getByText(/Mỗi bài tối đa 4 ảnh/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Gỡ anh-1.png' }));
    await user.upload(screen.getByTestId('attach-image'), png('to.png', 6 * 1024 * 1024));
    expect(screen.getByText(/"to.png" vượt quá 5 MB/)).toBeInTheDocument();
  });
});
