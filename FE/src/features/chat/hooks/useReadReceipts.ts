import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chatApi } from '../api';
import type { ChannelRead } from '../model/chat-schemas';
import type { ChatMessage } from './useChat';

/** Gộp nhiều tin tới liền nhau thành một lần báo đã đọc. */
export const MARK_READ_DELAY_MS = 500;

/** Tab đang hiển thị hay không (BR-F13-05). */
function usePageVisible() {
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible');
  useEffect(() => {
    const update = () => setVisible(document.visibilityState === 'visible');
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);
  return visible;
}

interface Options {
  channelId: string;
  /** Tin đang có trên màn hình (cũ → mới). */
  items: ChatMessage[];
  /** false: kênh không có đã xem, hoặc chưa tải xong tin. */
  enabled: boolean;
  /** Mốc đọc của mình vừa được lưu. */
  onRead?: () => void;
}

/**
 * Đã xem (F13): báo mốc đọc của mình khi tin mới nhất hiện ra lúc tab đang hiển thị,
 * và cho biết ai đã đọc tới một tin.
 */
export function useReadReceipts({ channelId, items, enabled, onRead }: Options) {
  const [reads, setReads] = useState<ReadonlyMap<string, ChannelRead>>(new Map());
  const visible = usePageVisible();
  const markedId = useRef<string | null>(null);
  const onReadRef = useRef(onRead);
  onReadRef.current = onRead;

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    // Sự kiện tới trong lúc đang tải danh sách mới hơn danh sách: giữ lại để ghi đè.
    let live = new Map<string, ChannelRead | null>();
    const load = () => {
      const since = new Map<string, ChannelRead | null>();
      live = since;
      chatApi.getReads(channelId, controller.signal).then(
        (list) => {
          if (controller.signal.aborted) return;
          const next = new Map(list.map((read) => [read.user.id, read]));
          since.forEach((read, userId) => (read ? next.set(userId, read) : next.delete(userId)));
          setReads(next);
        },
        () => undefined, // không tải được: chỉ không hiện "đã xem"
      );
    };
    const unsubscribe = chatApi.subscribe(
      channelId,
      (event) => {
        if (event.type !== 'CHANNEL_READ') return;
        const userId = event.user.id;
        const read = event.messageId === null ? null : { user: event.user, messageId: event.messageId };
        live.set(userId, read);
        setReads((current) => {
          const next = new Map(current);
          if (read) next.set(userId, read);
          else next.delete(userId);
          return next;
        });
      },
      (status) => {
        if (status === 'reconnected') load();
      },
    );
    load();
    return () => {
      controller.abort();
      unsubscribe();
      setReads(new Map());
      markedId.current = null;
    };
  }, [channelId, enabled]);

  const lastId = items.filter((m) => m.status === 'sent').at(-1)?.id ?? null;
  useEffect(() => {
    if (!enabled || !visible || !lastId || markedId.current === lastId) return;
    const timer = setTimeout(() => {
      chatApi.markRead(channelId, lastId).then(
        () => {
          markedId.current = lastId;
          onReadRef.current?.();
        },
        () => undefined, // tin tới sau hoặc lần quay lại tab sau sẽ báo lại
      );
    }, MARK_READ_DELAY_MS);
    return () => clearTimeout(timer);
  }, [channelId, enabled, visible, lastId]);

  const order = useMemo(() => new Map(items.map((m, index) => [m.id, index])), [items]);
  /** Những người đã đọc tới tin này (hoặc tin sau nó). */
  const readersOf = useCallback(
    (messageId: string) => {
      const target = order.get(messageId);
      if (target === undefined) return [];
      return [...reads.values()].filter((read) => (order.get(read.messageId) ?? -1) >= target).map((read) => read.user);
    },
    [order, reads],
  );

  return { readersOf };
}
