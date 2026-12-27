import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import { AuthProvider } from '../../auth';
import { chatApi } from '../api';
import * as mockApi from '../api/chat-api.mock';
import { ChatWorkspace } from '../components/ChatWorkspace';
import { DirectChat } from '../components/DirectChat';
import { ReadReceipts } from '../components/ReadReceipts';
import type { ChatEvent, Message } from '../model/chat-schemas';

const ME = 'u-demo';
const AN = { id: 'an', fullName: 'An Nguyễn', avatarUrl: null };

const listeners = new Set<(event: ChatEvent) => void>();
const emit = (event: ChatEvent) => act(() => listeners.forEach((fn) => fn(event)));
const readTo = (user: typeof AN, messageId: string) => emit({ type: 'CHANNEL_READ', channelId: 'c1', user, messageId });

function msg(id: string, authorId: string, minute: number): Message {
  const createdAt = new Date(Date.UTC(2026, 11, 27, 8, minute)).toISOString();
  return {
    id, channelId: 'c1', clientId: null, author: { id: authorId, fullName: authorId, avatarUrl: null, universityName: null }, authorRole: null,
    content: `nội dung ${id}`, attachments: [], replyTo: null, isEdited: false, isDeleted: false, pinnedAt: null, createdAt, updatedAt: createdAt,
  };
}

function setVisibility(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => void document.dispatchEvent(new Event('visibilitychange')));
}

beforeEach(() => {
  listeners.clear();
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start(ME);
  vi.spyOn(chatApi, 'subscribe').mockImplementation((...args) => {
    listeners.add(args[1]);
    return () => listeners.delete(args[1]);
  });
  vi.spyOn(chatApi, 'getPins').mockResolvedValue([]);
  vi.spyOn(chatApi, 'getReads').mockResolvedValue([]);
  vi.spyOn(chatApi, 'markRead').mockResolvedValue(undefined);
  vi.spyOn(chatApi, 'getMessages').mockResolvedValue({ items: [msg('m1', 'an', 0), msg('m2', ME, 1), msg('m3', ME, 2)], hasMore: false });
});
afterEach(() => {
  Reflect.deleteProperty(document, 'visibilityState');
});

async function renderDirect(onRead = vi.fn()) {
  render(
    <AuthProvider>
      <MemoryRouter>
        <DirectChat channelId="c1" partner={{ ...AN, universityName: null }} canMessage onRead={onRead} />
      </MemoryRouter>
    </AuthProvider>,
  );
  await screen.findByText('nội dung m3');
  return onRead;
}

describe('F13 — đã xem ở tin nhắn riêng', () => {
  it('AC-F13-04: hiện "Đã xem" khi người kia đọc tới tin cuối của mình, không cần tải lại', async () => {
    await renderDirect();
    await waitFor(() => expect(chatApi.getReads).toHaveBeenCalled());
    readTo(AN, 'm2');
    expect(screen.queryByText('Đã xem')).not.toBeInTheDocument();
    readTo(AN, 'm3');
    expect(screen.getByText('Đã xem')).toBeInTheDocument();
    // Mình gửi thêm tin: tin mới chưa được xem
    emit({ type: 'MESSAGE_CREATED', message: msg('m4', ME, 3) });
    expect(screen.queryByText('Đã xem')).not.toBeInTheDocument();
  });

  it('AC-F13-04: mở lại cuộc trò chuyện đã được xem thì hiện ngay; mốc của chính mình không tính', async () => {
    vi.mocked(chatApi.getReads).mockResolvedValue([
      { user: AN, messageId: 'm3' },
      { user: { ...AN, id: ME }, messageId: 'm3' },
    ]);
    await renderDirect();
    expect(await screen.findByText('Đã xem')).toBeInTheDocument();
    emit({ type: 'CHANNEL_READ', channelId: 'c1', user: { id: 'an' }, messageId: null });
    expect(screen.queryByText('Đã xem')).not.toBeInTheDocument();
  });

  it('BR-F13-05: mở kênh thì báo đã đọc tới tin cuối một lần rồi gọi onRead', async () => {
    const onRead = await renderDirect();
    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(1));
    expect(vi.mocked(chatApi.markRead).mock.calls).toEqual([['c1', 'm3']]);
  });

  it('AC-F13-06: tab đang ẩn thì tin mới không đổi mốc đọc, quay lại tab mới báo', async () => {
    const onRead = await renderDirect();
    await waitFor(() => expect(onRead).toHaveBeenCalledTimes(1));
    setVisibility('hidden');
    emit({ type: 'MESSAGE_CREATED', message: msg('m4', 'an', 3) });
    await screen.findByText('nội dung m4');
    await act(() => new Promise((r) => setTimeout(r, 700)));
    expect(chatApi.markRead).toHaveBeenCalledTimes(1);
    setVisibility('visible');
    await waitFor(() => expect(chatApi.markRead).toHaveBeenLastCalledWith('c1', 'm4'));
  });
});

describe('F13 — đã xem ở kênh Space', () => {
  const BINH = { id: 'binh', fullName: 'Bình Trần', avatarUrl: null };
  const people = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `u${i}`, fullName: `Người ${i}`, avatarUrl: null }));

  async function renderRoom(kind: 'SPACE' | 'COMMUNITY') {
    const room = await mockApi.getRoom('SPACE', 'expense-tracker');
    render(
      <AuthProvider>
        <MemoryRouter>
          <ChatWorkspace room={{ ...room, kind }} />
        </MemoryRouter>
      </AuthProvider>,
    );
    await screen.findByText('nội dung m3');
  }

  it('AC-F13-05: dưới tin cuối chỉ có người đã đọc tới đó; người đọc sau hiện thêm; người rời nhóm biến mất', async () => {
    vi.mocked(chatApi.getReads).mockResolvedValue([
      { user: AN, messageId: 'm3' },
      { user: BINH, messageId: 'm2' },
      { user: { ...AN, id: ME, fullName: 'Tôi' }, messageId: 'm3' },
    ]);
    await renderRoom('SPACE');
    expect(await screen.findByRole('group', { name: 'Đã xem: An Nguyễn' })).toBeInTheDocument();
    readTo(BINH, 'm3');
    expect(screen.getByRole('group', { name: 'Đã xem: An Nguyễn, Bình Trần' })).toBeInTheDocument();
    emit({ type: 'CHANNEL_READ', channelId: 'c1', user: { id: 'an' }, messageId: null });
    expect(screen.getByRole('group', { name: 'Đã xem: Bình Trần' })).toBeInTheDocument();
  });

  it('BR-F13-08: không tính người gửi tin cuối', async () => {
    vi.mocked(chatApi.getMessages).mockResolvedValue({ items: [msg('m3', 'an', 2)], hasMore: false });
    vi.mocked(chatApi.getReads).mockResolvedValue([AN, BINH].map((user) => ({ user, messageId: 'm3' })));
    await renderRoom('SPACE');
    expect(await screen.findByRole('group', { name: 'Đã xem: Bình Trần' })).toBeInTheDocument();
  });

  it('Q-F13-02: kênh cộng đồng không tải và không báo đã xem', async () => {
    await renderRoom('COMMUNITY');
    await act(() => new Promise((r) => setTimeout(r, 700)));
    expect(chatApi.getReads).not.toHaveBeenCalled();
    expect(chatApi.markRead).not.toHaveBeenCalled();
  });

  it('tối đa 5 ảnh kèm "+N"; BR-F13-08: trên 20 người chỉ hiện số', () => {
    const { rerender, container } = render(<ReadReceipts readers={people(8)} />);
    expect(screen.getByTitle('Người 4')).toBeInTheDocument();
    expect(screen.queryByTitle('Người 5')).not.toBeInTheDocument();
    expect(screen.getByText('+3')).toBeInTheDocument();
    rerender(<ReadReceipts readers={people(20)} />);
    expect(screen.getByText('+15')).toBeInTheDocument();
    rerender(<ReadReceipts readers={people(21)} />);
    expect(container).toHaveTextContent(/^Đã xem 21$/);
  });
});
