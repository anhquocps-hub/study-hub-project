import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import { AuthProvider } from '../../auth';
import { chatApi } from '../api';
import { DirectChat } from '../components/DirectChat';
import type { ChatEvent, Message } from '../model/chat-schemas';

const ME = 'u-demo';
const AN = { id: 'an', fullName: 'An Nguyễn', avatarUrl: null };

const listeners = new Set<(event: ChatEvent) => void>();
const emit = (event: ChatEvent) => act(() => listeners.forEach((fn) => fn(event)));
const readTo = (user: typeof AN, messageId: string | null) => emit({ type: 'CHANNEL_READ', channelId: 'c1', user, messageId });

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
    readTo(AN, null);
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
