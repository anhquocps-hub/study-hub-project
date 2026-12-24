import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import { AuthProvider } from '../../auth';
import * as chatApi from '../api/chat-api.mock';
import { ChatWorkspace } from '../components/ChatWorkspace';
import type { ChatRoom } from '../model/chat-schemas';

async function renderRoom(patch: Partial<ChatRoom> = {}) {
  const room = { ...(await chatApi.getRoom('SPACE', 'expense-tracker')), ...patch };
  render(
    <AuthProvider>
      <MemoryRouter>
        <ChatWorkspace room={room} />
      </MemoryRouter>
    </AuthProvider>,
  );
  await screen.findAllByText(/Tối nay/);
  return userEvent.setup();
}

const box = () => screen.getByRole('combobox', { name: /Tin nhắn gửi vào/ });

beforeEach(() => {
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start('u-demo');
});

describe('F09 — màn hình chat', () => {
  it('gửi tin: hiện ngay rồi thành tin đã lưu; Markdown được hiển thị', async () => {
    const user = await renderRoom();
    await user.type(box(), 'Mình làm **API** nhé{Enter}');
    const mine = await screen.findByRole('article', { name: /Tin nhắn của Sinh viên Demo/ });
    expect(within(mine).getByText('API').tagName).toBe('STRONG');
    await waitFor(() => expect(within(mine).queryByText('Đang gửi…')).not.toBeInTheDocument());
    expect(box()).toHaveValue('');
  });

  it('không gửi được tin rỗng', async () => {
    const user = await renderRoom();
    await user.type(box(), '   {Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Tin nhắn không được để trống.');
  });

  it('trả lời một tin: thanh "Đang trả lời", tin gửi đi có trích dẫn', async () => {
    const user = await renderRoom();
    const target = screen.getByRole('article', { name: /Tin nhắn của Lê Nam/ });
    await user.click(within(target).getByRole('button', { name: 'Trả lời' }));
    expect(screen.getByText(/Đang trả lời/)).toHaveTextContent('Lê Nam');
    await user.type(box(), 'Ok anh{Enter}');
    const reply = (await screen.findAllByRole('article', { name: /Tin nhắn của Sinh viên Demo/ })).at(-1)!;
    expect(within(reply).getByText(/Tối nay 20h team/)).toBeInTheDocument();
    expect(screen.queryByText(/Đang trả lời/)).not.toBeInTheDocument();
  });

  it('sửa và xóa tin của mình; tin người khác không có nút Sửa', async () => {
    const user = await renderRoom();
    expect(within(screen.getByRole('article', { name: /Tin nhắn của Lê Nam/ })).queryByRole('button', { name: 'Sửa' })).toBeNull();

    await user.type(box(), 'Bản nháp{Enter}');
    const mine = (await screen.findAllByRole('article', { name: /Tin nhắn của Sinh viên Demo/ })).at(-1)!;
    await waitFor(() => expect(within(mine).queryByText('Đang gửi…')).not.toBeInTheDocument());
    await user.click(within(mine).getByRole('button', { name: 'Sửa' }));
    const editor = within(mine).getByRole('textbox', { name: 'Sửa tin nhắn' });
    await user.clear(editor);
    await user.type(editor, 'Bản chính{Enter}');
    expect(await screen.findByText('Bản chính')).toBeInTheDocument();
    expect(screen.getAllByText('(đã chỉnh sửa)').length).toBeGreaterThan(0);

    const edited = screen.getByText('Bản chính').closest('article')!;
    await user.click(within(edited as HTMLElement).getByRole('button', { name: 'Xóa' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Xóa' }));
    expect(await screen.findByText('Tin nhắn đã bị xóa')).toBeInTheDocument();
  });

  it('nhóm đã đóng: không có ô soạn, chỉ xem', async () => {
    await renderRoom({ canPost: false });
    expect(screen.queryByRole('combobox', { name: /Tin nhắn gửi vào/ })).toBeNull();
    expect(screen.getByRole('note')).toHaveTextContent('Nhóm đã đóng');
    expect(within(screen.getByRole('article', { name: /Tin nhắn của Lê Nam/ })).queryByRole('button', { name: 'Trả lời' })).toBeNull();
  });
});

describe('màn hẹp và nút trên thanh tiêu đề', () => {
  it('nút "Kênh" mở ngăn danh sách kênh; chọn kênh thì ngăn đóng và đổi kênh', async () => {
    const user = await renderRoom();
    await user.click(screen.getByRole('button', { name: 'Kênh' }));
    const sheet = await screen.findByRole('dialog', { name: /Kênh của/ });
    const channels = within(sheet).getAllByRole('button').filter((b) => !b.getAttribute('aria-current') && b.textContent);
    const target = channels.find((b) => b.closest('nav'))!;
    const name = target.querySelector('[class*="channelName"]')!.textContent!;
    await user.click(target);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    const sidebar = screen.getByRole('complementary', { name: /Kênh của/ });
    expect(within(sidebar).getByRole('button', { current: 'page' })).toHaveTextContent(name);
  });

  it('nút tìm kiếm bật/tắt ô tìm tin nhắn và xóa từ khóa khi tắt', async () => {
    const user = await renderRoom();
    const toggle = screen.getByRole('button', { name: 'Tìm kiếm tin nhắn' });
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await user.type(screen.getByRole('searchbox', { name: 'Tìm kiếm tin nhắn' }), 'zzzz-khong-co');
    expect(screen.getByText('Không có tin nhắn nào khớp từ khóa.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Đóng tìm kiếm tin nhắn' }));
    expect(screen.getByRole('searchbox', { name: 'Tìm kiếm tin nhắn' })).toHaveValue('');
  });

  it('Space không có nút Mời giả và không có nút Cài đặt khi không có menu', async () => {
    await renderRoom();
    expect(screen.queryByRole('button', { name: /^Mời/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cài đặt' })).not.toBeInTheDocument();
  });

  it('tạo kênh: thành viên thường không thấy nút "+"', async () => {
    await renderRoom({ viewerRole: 'MEMBER' });
    expect(screen.queryByRole('button', { name: 'Tạo kênh mới' })).toBeNull();
  });

  it('tạo kênh: tên chuẩn hóa khi gõ, tên sai bị chặn; tạo xong chuyển sang kênh mới', async () => {
    const user = await renderRoom({ viewerRole: 'OWNER' });
    await user.click(screen.getAllByRole('button', { name: 'Tạo kênh mới' })[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Tạo kênh mới' });
    const input = within(dialog).getByLabelText(/Tên kênh/);
    await user.type(input, 'x');
    await user.click(within(dialog).getByRole('button', { name: 'Tạo kênh' }));
    expect(within(dialog).getByText(/Tên kênh dài 2–32 ký tự/)).toBeInTheDocument();

    await user.clear(input);
    await user.type(input, 'Tai Lieu');
    expect(input).toHaveValue('tai-lieu');
    await user.click(within(dialog).getByRole('button', { name: 'Tạo kênh' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tạo kênh mới' })).toBeNull());
    expect(await screen.findByRole('heading', { level: 1, name: /tai-lieu/ })).toBeInTheDocument();
  });
});

