import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import { AuthProvider } from '../../auth';
import { chatApi } from '../api';
import * as mockApi from '../api/chat-api.mock';
import { ChatWorkspace } from '../components/ChatWorkspace';
import { DirectChat } from '../components/DirectChat';
import { ReadReceipts } from '../components/ReadReceipts';
import { typingText } from '../components/TypingIndicator';
import { useReadReceipts } from '../hooks/useReadReceipts';
import { useTyping } from '../hooks/useTyping';
import type { ChatMessage } from '../hooks/useChat';
import type { ChannelReader, ChatEvent, ConnectionStatus } from '../model/chat-schemas';

/** Thay kết nối realtime bằng danh sách người nghe để test tự phát sự kiện. */
let listeners: Set<{ onEvent: (event: ChatEvent) => void; onStatus?: (status: ConnectionStatus) => void }>;
const emit = (event: ChatEvent) => act(() => listeners.forEach((l) => l.onEvent(event)));
const typing = (channelId: string, userId: string, fullName: string, value = true) =>
  emit({ type: 'TYPING', channelId, userId, fullName, typing: value });

function setVisible(visible: boolean) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visible ? 'visible' : 'hidden');
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

beforeEach(() => {
  listeners = new Set();
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start('u-demo');
  vi.spyOn(chatApi, 'subscribe').mockImplementation((_channelId: string, onEvent: (event: ChatEvent) => void, onStatus?: (status: ConnectionStatus) => void) => {
    const listener = { onEvent, onStatus };
    listeners.add(listener);
    return () => void listeners.delete(listener);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const message = (id: string, authorId = 'me', channelId = 'c1'): ChatMessage => ({
  id,
  channelId,
  clientId: null,
  author: { id: authorId, fullName: authorId, avatarUrl: null, universityName: null },
  authorRole: null,
  content: id,
  attachments: [],
  replyTo: null,
  isEdited: false,
  isDeleted: false,
  pinnedAt: null,
  createdAt: '2026-12-27T08:00:00.000Z',
  updatedAt: '2026-12-27T08:00:00.000Z',
  status: 'sent',
});
const reader = (userId: string, messageId: string): ChannelReader => ({ userId, fullName: `Bạn ${userId}`, avatarUrl: null, messageId });

describe('Đang gõ', () => {
  it('BR-F13-04: câu chữ theo số người gõ', () => {
    expect(typingText([])).toBe('');
    expect(typingText(['An'])).toBe('An đang gõ…');
    expect(typingText(['An', 'Bình'])).toBe('An và Bình đang gõ…');
    expect(typingText(['An', 'Bình', 'Cường'])).toBe('3 người đang gõ…');
  });

  it('BR-F13-01: báo tối đa 1 lần mỗi 3 giây; hết chữ hoặc rời kênh thì báo thôi gõ', () => {
    vi.useFakeTimers();
    const send = vi.spyOn(chatApi, 'sendTyping').mockImplementation(() => {});
    const { result, unmount } = renderHook(() => useTyping('c1'));

    act(() => ['a', 'ab', 'abc'].forEach(() => result.current.notifyTyping(true)));
    expect(send.mock.calls).toEqual([['c1', true]]);
    act(() => vi.advanceTimersByTime(3000));
    act(() => result.current.notifyTyping(true));
    expect(send).toHaveBeenCalledTimes(2);

    act(() => result.current.notifyTyping(false));
    act(() => result.current.notifyTyping(false));
    expect(send.mock.calls.slice(2)).toEqual([['c1', false]]);

    // Gõ tiếp ngay sau khi gửi: chờ đủ 3 giây rồi báo
    act(() => result.current.notifyTyping(true));
    expect(send).toHaveBeenCalledTimes(3);
    act(() => vi.advanceTimersByTime(3000));
    expect(send).toHaveBeenLastCalledWith('c1', true);

    unmount();
    expect(send).toHaveBeenLastCalledWith('c1', false);
  });

  it('AC-F13-02, BR-F13-03: ẩn khi nhận thôi gõ, khi tin tới, hoặc sau 6 giây không có tín hiệu', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useTyping('c1'));
    typing('c1', 'an', 'An');
    typing('c1', 'an', 'An');
    expect(result.current.typingNames).toEqual(['An']);
    typing('c1', 'an', 'An', false);
    expect(result.current.typingNames).toEqual([]);

    typing('c1', 'an', 'An');
    emit({ type: 'MESSAGE_CREATED', message: message('m1', 'an') });
    expect(result.current.typingNames).toEqual([]);

    typing('c1', 'an', 'An');
    act(() => vi.advanceTimersByTime(4000));
    typing('c1', 'an', 'An'); // tín hiệu mới: tính lại 6 giây
    act(() => vi.advanceTimersByTime(5900));
    expect(result.current.typingNames).toEqual(['An']);
    act(() => vi.advanceTimersByTime(200));
    expect(result.current.typingNames).toEqual([]);
  });

  it('AC-F13-01: kênh Space hiện dòng đang gõ; gõ và gửi tin thì báo lên server', async () => {
    const send = vi.spyOn(chatApi, 'sendTyping').mockImplementation(() => {});
    const room = await mockApi.getRoom('SPACE', 'expense-tracker');
    const channelId = room.channelGroups[0].channels[0].id;
    render(
      <AuthProvider>
        <MemoryRouter>
          <ChatWorkspace room={room} />
        </MemoryRouter>
      </AuthProvider>,
    );
    await screen.findAllByText(/Tối nay/);
    typing(channelId, 'an', 'An');
    expect(screen.getByText('An đang gõ…')).toHaveAttribute('aria-live', 'polite');

    const user = userEvent.setup();
    await user.type(screen.getByRole('combobox', { name: /Tin nhắn gửi vào/ }), 'Chào');
    expect(send.mock.calls).toEqual([[channelId, true]]);
    await user.keyboard('{Enter}');
    expect(send).toHaveBeenLastCalledWith(channelId, false);
  });

  it('AC-F13-01: kênh cộng đồng có đang gõ nhưng không tải đã xem', async () => {
    const send = vi.spyOn(chatApi, 'sendTyping').mockImplementation(() => {});
    const reads = vi.spyOn(chatApi, 'getChannelReads');
    const room = { ...(await mockApi.getRoom('SPACE', 'expense-tracker')), kind: 'COMMUNITY' as const };
    const channelId = room.channelGroups[0].channels[0].id;
    render(
      <AuthProvider>
        <MemoryRouter>
          <ChatWorkspace room={room} />
        </MemoryRouter>
      </AuthProvider>,
    );
    await screen.findAllByText(/Tối nay/);
    typing(channelId, 'an', 'An');
    expect(screen.getByText('An đang gõ…')).toBeInTheDocument();

    await userEvent.setup().type(screen.getByRole('combobox', { name: /Tin nhắn gửi vào/ }), 'Chào');
    expect(send.mock.calls).toEqual([[channelId, true]]);
    expect(reads).not.toHaveBeenCalled();
  });
});

describe('Đã xem ở kênh Space', () => {
  it('AC-F13-05: chỉ người đã đọc tới tin cuối; người mới đọc thì hiện thêm; bỏ mình và người gửi', async () => {
    let readers = [reader('b', 'm2'), reader('c', 'm1'), reader('me', 'm2'), reader('an', 'm2')];
    vi.spyOn(chatApi, 'getChannelReads').mockImplementation(async () => readers);
    vi.spyOn(chatApi, 'markChannelRead').mockResolvedValue();
    const items = [message('m1'), message('m2', 'an')];
    const { result } = renderHook(() => useReadReceipts('c1', items, 'me'));
    await waitFor(() => expect(result.current.map((r) => r.userId)).toEqual(['b']));

    emit({ type: 'CHANNEL_READ', channelId: 'c1', userId: 'c', messageId: 'm2' });
    expect(result.current.map((r) => r.userId)).toEqual(['b', 'c']);

    // Người đọc lần đầu chưa có trong danh sách: tải lại để có tên
    readers = [...readers, reader('d', 'm2')];
    emit({ type: 'CHANNEL_READ', channelId: 'c1', userId: 'd', messageId: 'm2' });
    await waitFor(() => expect(result.current.map((r) => r.userId)).toContain('d'));
  });

  it('AC-F13-06: đang ở tab khác thì mốc đọc không đổi, quay lại tab mới báo', async () => {
    vi.spyOn(chatApi, 'getChannelReads').mockResolvedValue([]);
    const mark = vi.spyOn(chatApi, 'markChannelRead').mockResolvedValue();
    const { rerender } = renderHook(({ items }) => useReadReceipts('c1', items, 'me'), { initialProps: { items: [message('m1')] } });
    await waitFor(() => expect(mark.mock.calls).toEqual([['c1', 'm1']]));

    setVisible(false);
    rerender({ items: [message('m1'), message('m2', 'an')] });
    expect(mark).toHaveBeenCalledTimes(1);
    setVisible(true);
    await waitFor(() => expect(mark).toHaveBeenLastCalledWith('c1', 'm2'));
  });

  it('không gọi API khi tắt (kênh cộng đồng), và không báo tin của kênh cũ khi vừa đổi kênh', async () => {
    const list = vi.spyOn(chatApi, 'getChannelReads').mockResolvedValue([]);
    const mark = vi.spyOn(chatApi, 'markChannelRead').mockResolvedValue();
    const items = [message('m1')];
    const { rerender } = renderHook(({ channelId, enabled }) => useReadReceipts(channelId, items, 'me', enabled), {
      initialProps: { channelId: 'c1', enabled: false },
    });
    await act(async () => {});
    expect(list).not.toHaveBeenCalled();
    rerender({ channelId: 'c2', enabled: true });
    await waitFor(() => expect(list).toHaveBeenCalled());
    expect(mark).not.toHaveBeenCalled();
  });

  it('tối đa 5 ảnh kèm "+N"; trên 20 người thì chỉ hiện số', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => reader(String(i), 'm1'));
    const { rerender } = render(<ReadReceipts readers={many(7)} />);
    expect(screen.getAllByTitle(/^Bạn/)).toHaveLength(5);
    expect(screen.getByText('+2')).toBeInTheDocument();
    rerender(<ReadReceipts readers={many(21)} />);
    expect(screen.getByText('Đã xem 21')).toBeInTheDocument();
    expect(screen.queryByTitle(/^Bạn/)).toBeNull();
  });
});

describe('Đã xem ở tin nhắn riêng', () => {
  const partner = { id: 'an', fullName: 'An', avatarUrl: null, universityName: null };
  const view = (otherReadAt: string | null) => (
    <AuthProvider>
      <MemoryRouter>
        <DirectChat channelId="c1" partner={partner} canMessage otherReadAt={otherReadAt} />
      </MemoryRouter>
    </AuthProvider>
  );

  it('AC-F13-04: hiện "Đã xem" khi người kia đọc sau tin cuối của mình', async () => {
    vi.spyOn(chatApi, 'getPins').mockResolvedValue([]);
    vi.spyOn(chatApi, 'getMessages').mockResolvedValue({ items: [message('Tin của mình', 'u-demo')], hasMore: false });
    const { rerender } = render(view(null));
    await screen.findByText('Tin của mình');
    expect(screen.queryByText('Đã xem')).toBeNull();
    rerender(view('2026-12-27T07:59:00.000Z'));
    expect(screen.queryByText('Đã xem')).toBeNull();
    rerender(view('2026-12-27T08:01:00.000Z'));
    expect(await screen.findByText('Đã xem')).toBeInTheDocument();
  });

  it('tin cuối là của người kia thì không hiện', async () => {
    vi.spyOn(chatApi, 'getPins').mockResolvedValue([]);
    vi.spyOn(chatApi, 'getMessages').mockResolvedValue({ items: [message('Tin của An', 'an')], hasMore: false });
    render(view('2026-12-27T09:00:00.000Z'));
    await screen.findByText('Tin của An');
    expect(screen.queryByText('Đã xem')).toBeNull();
  });
});
