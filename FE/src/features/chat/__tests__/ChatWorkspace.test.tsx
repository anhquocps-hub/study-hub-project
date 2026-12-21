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

const box = () => screen.getByRole('textbox', { name: /Tin nhắn gửi vào/ });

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
    expect(screen.queryByRole('textbox', { name: /Tin nhắn gửi vào/ })).toBeNull();
    expect(screen.getByRole('note')).toHaveTextContent('Nhóm đã đóng');
    expect(within(screen.getByRole('article', { name: /Tin nhắn của Lê Nam/ })).queryByRole('button', { name: 'Trả lời' })).toBeNull();
  });
});
