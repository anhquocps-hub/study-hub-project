import { useCallback, useEffect, useRef, useState } from 'react';
import { chatApi } from '../api';

/** BR-F13-01: gửi typing:start tối đa 1 lần mỗi 3 giây. */
export const TYPING_SEND_INTERVAL_MS = 3000;
/** BR-F13-03: không nhận thêm tín hiệu thì tự ẩn, phòng khi mất typing:stop (rớt mạng, đóng tab). */
export const TYPING_EXPIRE_MS = 6000;

interface TypingPerson {
  userId: string;
  fullName: string;
}

/**
 * "Đang gõ" của một kênh (F13): ai đang gõ, và hàm báo ô nhập của mình có chữ hay không.
 * Trạng thái chỉ nằm trong bộ nhớ trình duyệt, server không lưu.
 */
export function useTyping(channelId: string, enabled = true) {
  const [people, setPeople] = useState<TypingPerson[]>([]);
  const sender = useRef<{ active: boolean; lastStart: number; timer?: ReturnType<typeof setTimeout> }>({ active: false, lastStart: 0 });

  useEffect(() => {
    if (!enabled) return;
    const expiry = new Map<string, ReturnType<typeof setTimeout>>();
    const drop = (userId: string) => {
      clearTimeout(expiry.get(userId));
      expiry.delete(userId);
      setPeople((list) => (list.some((p) => p.userId === userId) ? list.filter((p) => p.userId !== userId) : list));
    };
    const clear = () => {
      expiry.forEach((timer) => clearTimeout(timer));
      expiry.clear();
      setPeople([]);
    };
    const unsubscribe = chatApi.subscribe(
      channelId,
      (event) => {
        if (event.type === 'MESSAGE_CREATED') drop(event.message.author.id);
        if (event.type !== 'TYPING') return;
        const { userId, fullName } = event;
        if (!event.typing) return drop(userId);
        clearTimeout(expiry.get(userId));
        expiry.set(userId, setTimeout(() => drop(userId), TYPING_EXPIRE_MS));
        setPeople((list) => (list.some((p) => p.userId === userId) ? list : [...list, { userId, fullName }]));
      },
      (status) => {
        if (status === 'reconnecting') clear();
      },
    );
    return () => {
      unsubscribe();
      clear();
    };
  }, [channelId, enabled]);

  const notifyTyping = useCallback(
    (hasText: boolean) => {
      if (!enabled) return;
      const state = sender.current;
      if (!hasText) {
        clearTimeout(state.timer);
        state.timer = undefined;
        if (state.active) chatApi.sendTyping(channelId, false);
        state.active = false;
        return;
      }
      const start = () => {
        state.timer = undefined;
        state.active = true;
        state.lastStart = Date.now();
        chatApi.sendTyping(channelId, true);
      };
      const wait = state.lastStart + TYPING_SEND_INTERVAL_MS - Date.now();
      if (wait <= 0) start();
      // Vừa gửi tin xong đã gõ tiếp: chờ đủ 3 giây rồi báo, thay vì bỏ qua lần gõ này
      else if (!state.active && !state.timer) state.timer = setTimeout(start, wait);
    },
    [channelId, enabled],
  );

  // Rời kênh thì báo thôi gõ
  useEffect(() => () => notifyTyping(false), [notifyTyping]);

  return { typingNames: people.map((p) => p.fullName), notifyTyping };
}
