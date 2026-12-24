import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { choosePostType } from '../../../test/post-form';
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
    await choosePostType(user, 'GENERAL');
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

describe('PostFormModal — emoji', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-demo');
  });

  it('chèn emoji vào vị trí con trỏ; Esc chỉ đóng bảng emoji, không đóng form', async () => {
    const { user } = renderForm();
    const content = screen.getByLabelText('Nội dung bài viết');
    await user.type(content, 'Ôn thi cùng nhau');
    await user.click(screen.getByRole('button', { name: 'Chèn emoji' }));
    await user.click(screen.getByRole('button', { name: 'Chèn 🔥' }));
    expect(content).toHaveValue('Ôn thi cùng nhau🔥');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('group', { name: 'Chọn emoji' })).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
});

describe('PostFormModal — gắn thẻ bạn bè', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-demo');
  });

  it('gõ @ hiện gợi ý, Enter để gắn thẻ; gửi kèm id người còn tên trong nội dung', async () => {
    const { onSubmit, user } = renderForm();
    await choosePostType(user, 'GENERAL');
    const content = screen.getByLabelText('Nội dung bài viết');
    await user.type(content, 'Cảm ơn @Trần');

    const list = await screen.findByRole('listbox', { name: 'Gợi ý người để gắn thẻ' });
    expect(within(list).getByRole('option', { name: /Trần Thị Nga/ })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{Enter}');
    expect(content).toHaveValue('Cảm ơn @Trần Thị Nga ');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    await user.type(content, 'đã chia sẻ tài liệu');
    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].mentionIds).toEqual(['u-tran-thi-nga']);
  });

  it('xóa tên đã gắn khỏi nội dung thì không gửi người đó; Esc chỉ đóng gợi ý', async () => {
    const { onSubmit, user } = renderForm();
    await choosePostType(user, 'GENERAL');
    const content = screen.getByLabelText('Nội dung bài viết');
    await user.type(content, 'Hỏi @Minh');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.type(content, '{Backspace}{Backspace}{Backspace}{Backspace}{Backspace}');
    await user.type(content, '@Minh');
    await screen.findByRole('listbox');
    await user.keyboard('{Tab}');
    await user.clear(content);
    await user.type(content, 'Đổi ý, không gắn thẻ ai nữa');
    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].mentionIds).toEqual([]);
  });
});

describe('PostFormModal — chọn loại bài', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-demo');
  });

  it('mở bằng bàn phím, mục có mô tả ngắn, Esc chỉ đóng danh sách và trả focus về nút', async () => {
    const onClose = vi.fn();
    render(<PostFormModal post={null} author={AUTHOR} onSubmit={vi.fn()} onClose={onClose} />);
    const user = userEvent.setup();
    const trigger = screen.getByRole('button', { name: 'Loại bài viết: Tìm đồng đội / Project' });

    trigger.focus();
    await user.keyboard('{Enter}');
    const menu = await screen.findByRole('menu', { name: /^Loại bài viết/ });
    expect(within(menu).getByRole('menuitemradio', { name: 'Tìm đồng đội / Project' })).toHaveAttribute('aria-checked', 'true');

    await user.keyboard('{ArrowDown}');
    // Enter mở danh sách và đặt focus vào mục đầu; mũi tên xuống sang mục kế, tooltip đọc mô tả của mục đó.
    const teammate = within(menu).getByRole('menuitemradio', { name: 'Tìm đồng đội / Project' });
    await waitFor(() => expect(teammate).toHaveFocus());
    expect(await screen.findByRole('tooltip')).toHaveTextContent(/Tuyển thành viên cho đồ án/);

    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('đổi loại bài thì hiện phần nhập riêng của loại đó', async () => {
    const { onSubmit, user } = renderForm();
    await choosePostType(user, 'QUESTION');
    expect(screen.getByRole('button', { name: 'Loại bài viết: Đặt câu hỏi' })).toBeInTheDocument();

    await user.type(screen.getByLabelText('Nội dung bài viết'), 'Lỗi CORS khi gọi API từ Vite?');
    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].type).toBe('QUESTION');
  });
});
