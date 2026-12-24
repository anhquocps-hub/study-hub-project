import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import { AuthProvider } from '../../auth';
import * as chatApi from '../api/chat-api.mock';
import { ChatWorkspace } from '../components/ChatWorkspace';
import type { ChatRoom } from '../model/chat-schemas';

// Kênh #chung của Space "expense-tracker" (mock): m-1 Lê Nam, m-2 Trần Minh Tuấn, m-3 Nguyễn Thị Mai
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

const pinBar = () => screen.queryByRole('region', { name: /Tin đã ghim/ });
const article = (name: RegExp) => screen.getAllByRole('article', { name })[0];

beforeEach(() => {
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start('u-demo');
});

afterEach(async () => {
  // Tin mock nằm trong bộ nhớ của module: bỏ ghim để test sau bắt đầu sạch
  for (const pin of await chatApi.getPins('et-chung')) await chatApi.setMessagePinned(pin.id, false);
});

describe('Ghim tin nhắn trong kênh', () => {
  it('trưởng nhóm ghim tối đa 3 tin; thanh tin ghim, nút "N ghim", bỏ ghim và tới tin', async () => {
    const user = await renderRoom({ viewerRole: 'OWNER' });
    expect(pinBar()).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /tin đã ghim/ })).not.toBeInTheDocument();

    for (const name of [/Tin nhắn của Lê Nam/, /Tin nhắn của Trần Minh Tuấn/, /Tin nhắn của Nguyễn Thị Mai/]) {
      await user.click(within(article(name)).getByRole('button', { name: 'Ghim' }));
      await waitFor(() => expect(within(article(name)).getByText('Đã ghim')).toBeInTheDocument());
    }
    const bar = pinBar()!;
    expect(within(bar).getAllByRole('listitem')).toHaveLength(3);
    expect(bar).toHaveTextContent('3/3 · bỏ ghim một tin để ghim tin khác');
    expect(screen.getByRole('button', { name: '3 tin đã ghim' })).toHaveAttribute('aria-expanded', 'true');

    // Đủ 3: tin mới không có nút "Ghim"
    await user.type(screen.getByRole('combobox', { name: /Tin nhắn gửi vào/ }), 'Tin thứ tư{Enter}');
    const fourth = (await screen.findAllByRole('article', { name: /Tin nhắn của Sinh viên Demo/ })).at(-1)!;
    await waitFor(() => expect(within(fourth).queryByText('Đang gửi…')).not.toBeInTheDocument());
    expect(within(fourth).queryByRole('button', { name: 'Ghim' })).not.toBeInTheDocument();

    // "Xem" ở thanh tin ghim: focus tới đúng tin
    await user.click(within(bar).getByRole('button', { name: /Xem tin ghim của Trần Minh Tuấn/ }));
    await waitFor(() => expect(article(/Tin nhắn của Trần Minh Tuấn/)).toHaveFocus());

    // Bỏ ghim từ thanh: còn 2/3, tin thứ tư có lại nút "Ghim"
    await user.click(within(bar).getByRole('button', { name: 'Bỏ ghim tin của Lê Nam' }));
    await waitFor(() => expect(within(pinBar()!).getAllByRole('listitem')).toHaveLength(2));
    expect(pinBar()).toHaveTextContent('2/3');
    expect(within(article(/Tin nhắn của Lê Nam/)).queryByText('Đã ghim')).not.toBeInTheDocument();
    expect(within(fourth).getByRole('button', { name: 'Ghim' })).toBeInTheDocument();

    // Nút "N ghim" thu gọn / mở thanh
    await user.click(screen.getByRole('button', { name: '2 tin đã ghim' }));
    expect(pinBar()).not.toBeInTheDocument();
  });

  it('thành viên thường thấy thanh tin ghim nhưng không có nút Ghim / Bỏ ghim hay số 2/3', async () => {
    await chatApi.setMessagePinned('m-1', true);
    await renderRoom({ viewerRole: 'MEMBER' });
    const bar = await screen.findByRole('region', { name: /Tin đã ghim/ });
    expect(within(bar).getByText('Lê Nam')).toBeInTheDocument();
    expect(bar).not.toHaveTextContent('/3');
    expect(screen.queryByRole('button', { name: /^(Ghim|Bỏ ghim)/ })).not.toBeInTheDocument();
  });

  it('người khác ghim / bỏ ghim: thanh cập nhật realtime', async () => {
    await renderRoom({ viewerRole: 'MEMBER' });
    await act(() => chatApi.setMessagePinned('m-3', true));
    const bar = await screen.findByRole('region', { name: /Tin đã ghim/ });
    expect(within(bar).getByText('Nguyễn Thị Mai')).toBeInTheDocument();
    await act(() => chatApi.setMessagePinned('m-3', false));
    await waitFor(() => expect(pinBar()).not.toBeInTheDocument());
  });
});
