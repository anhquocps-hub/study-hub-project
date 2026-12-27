import { useCallback, useEffect, useRef, useState } from 'react';
import { chatApi } from '../api';

/** BR-F13-01: báo "đang gõ" tối đa 1 lần mỗi 3 giây. */
export const TYPING_SEND_EVERY_MS = 3000;
/** BR-F13-03: tự ẩn nếu không nhận thêm tín hiệu. */
export const TYPING_EXPIRE_MS = 6000;

export interface Typer {
  userId: string;
  fullName: string;
}

/** Ai đang gõ trong kênh, và `onInput` để ô nhập báo mình đang gõ (F13). */
export function useTyping(channelId: string) {
  const [typers, setTypers] = useState<Typer[]>([]);
  /** Lần cuối gửi typing:start; null = đang không gõ. */
  const sentAt = useRef<number | null>(null);

  useEffect(() => {
    const timers = new Map<string, ReturnType<typeof setTimeout>>();
    const remove = (userId: string) => {
      clearTimeout(timers.get(userId));
      timers.delete(userId);
      setTypers((list) => (list.some((t) => t.userId === userId) ? list.filter((t) => t.userId !== userId) : list));
    };
    const clear = () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
      setTypers([]);
    };

    const unsubscribe = chatApi.subscribe(
      channelId,
      (event) => {
        if (event.type === 'MESSAGE_CREATED') remove(event.message.author.id);
        if (event.type !== 'TYPING') return;
        const { userId, fullName } = event;
        if (!event.typing) return remove(userId);
        clearTimeout(timers.get(userId));
        timers.set(userId, setTimeout(() => remove(userId), TYPING_EXPIRE_MS));
        setTypers((list) => (list.some((t) => t.userId === userId) ? list : [...list, { userId, fullName }]));
      },
      (status) => {
        if (status === 'reconnecting') clear();
      },
    );
    return () => {
      if (sentAt.current !== null) chatApi.sendTyping(channelId, false);
      sentAt.current = null;
      unsubscribe();
      clear();
    };
  }, [channelId]);

  /** Gọi mỗi khi nội dung ô nhập đổi; chuỗi trống = đã xóa hết hoặc đã gửi. */
  const onInput = useCallback(
    (text: string) => {
      if (!text.trim()) {
        if (sentAt.current !== null) chatApi.sendTyping(channelId, false);
        sentAt.current = null;
        return;
      }
      const now = Date.now();
      if (sentAt.current !== null && now - sentAt.current < TYPING_SEND_EVERY_MS) return;
      sentAt.current = now;
      chatApi.sendTyping(channelId, true, () => {
        if (sentAt.current === now) sentAt.current = null;
      });
    },
    [channelId],
  );

  return { typers, onInput };
}
