import { useEffect, useMemo, useRef, useState } from 'react';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { useDocumentVisible } from '../../../shared/hooks/use-document-visible';
import { chatApi } from '../api';
import type { ChannelReader } from '../model/chat-schemas';
import type { ChatMessage } from './useChat';

const RELOAD_DELAY_MS = 300;

/**
 * "Đã xem" của kênh Space (F13): báo mình đã đọc tới tin cuối khi tab đang hiển thị (BR-F13-05), và trả về
 * những người khác đã đọc tới tin cuối. Lỗi chỉ làm mất dòng "đã xem", không chặn khung chat.
 */
export function useReadReceipts(channelId: string, items: ChatMessage[], viewerId: string | null, enabled = true) {
  const isVisible = useDocumentVisible();
  const { state, retry } = useAsyncData(`channel-reads:${enabled ? channelId : 'off'}`, (signal) =>
    enabled ? chatApi.getChannelReads(channelId, signal) : Promise.resolve([]),
  );
  const [loaded, setLoaded] = useState<{ channelId: string; readers: ChannelReader[] }>({ channelId, readers: [] });
  const readersRef = useRef<ChannelReader[]>([]);
  /** Mốc tới trong lúc đang tải danh sách: đè lên kết quả tải, vì kết quả có thể cũ hơn. */
  const during = useRef(new Map<string, string>());

  useEffect(() => {
    if (state.status === 'loading') during.current.clear();
    if (state.status !== 'success') return;
    const readers = state.data.map((r) => ({ ...r, messageId: during.current.get(r.userId) ?? r.messageId }));
    readersRef.current = readers;
    setLoaded({ channelId, readers });
  }, [state, channelId]);

  useEffect(() => {
    if (!enabled) return;
    readersRef.current = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = chatApi.subscribe(
      channelId,
      (event) => {
        if (event.type !== 'CHANNEL_READ' || event.userId === viewerId) return;
        during.current.set(event.userId, event.messageId);
        if (!readersRef.current.some((r) => r.userId === event.userId)) {
          // Người đọc lần đầu: sự kiện không có tên và ảnh nên tải lại danh sách
          clearTimeout(timer);
          timer = setTimeout(retry, RELOAD_DELAY_MS);
          return;
        }
        const readers = readersRef.current.map((r) => (r.userId === event.userId ? { ...r, messageId: event.messageId } : r));
        readersRef.current = readers;
        setLoaded({ channelId, readers });
      },
      (status) => {
        if (status === 'reconnected') retry();
      },
    );
    return () => {
      clearTimeout(timer);
      unsubscribe();
    };
  }, [channelId, enabled, retry, viewerId]);

  // Vừa đổi kênh thì `items` còn là tin của kênh cũ trong một nhịp: bỏ qua
  const last = [...items].reverse().find((m) => m.status === 'sent' && m.channelId === channelId) ?? null;
  const lastId = last?.id ?? null;
  const markedId = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled || !isVisible || !lastId || markedId.current === lastId) return;
    markedId.current = lastId;
    chatApi.markChannelRead(channelId, lastId).catch(() => {
      if (markedId.current === lastId) markedId.current = null; // lần sau thử lại
    });
  }, [channelId, enabled, isVisible, lastId]);

  const isTail = last !== null && items[items.length - 1] === last;
  const authorId = last?.author.id ?? null;
  return useMemo(
    () =>
      enabled && isTail && loaded.channelId === channelId
        ? loaded.readers.filter((r) => r.messageId === lastId && r.userId !== viewerId && r.userId !== authorId)
        : [],
    [enabled, isTail, loaded, channelId, lastId, viewerId, authorId],
  );
}
