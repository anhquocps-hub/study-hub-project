import { useCallback, useEffect, useState } from 'react';
import { notificationsApi } from '../api';
import type { Notification } from '../model/notification-schemas';
import { markNotificationsRead, subscribeRead } from './read-sync';

/**
 * Thông báo của người đang đăng nhập: tải 20 cái mới nhất, nhận thêm realtime,
 * kết nối lại thì tải lại để không sót. Đánh dấu đã đọc cập nhật ngay trên giao diện.
 */
export function useNotifications(enabled: boolean) {
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const reload = useCallback(async (signal?: AbortSignal) => {
    try {
      const page = await notificationsApi.listNotifications({ limit: 20 }, signal);
      if (signal?.aborted) return;
      setItems(page.items);
      setUnreadCount(page.unreadCount);
      setStatus('ready');
    } catch {
      if (!signal?.aborted) setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    void reload(controller.signal);
    const unsubscribe = notificationsApi.subscribeNotifications(
      (notification, unread) => {
        setItems((list) => [notification, ...list.filter((n) => n.id !== notification.id)].slice(0, 50));
        setUnreadCount(unread);
      },
      () => void reload(),
    );
    const offRead = subscribeRead({
      onRead: (ids) => {
        setItems((list) => list.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)));
        setUnreadCount((count) => (ids ? Math.max(0, count - ids.length) : 0));
      },
      onSynced: setUnreadCount,
      onFailed: () => void reload(),
    });
    return () => {
      controller.abort();
      unsubscribe();
      offRead();
    };
  }, [enabled, reload]);

  return { items, unreadCount, status, markRead: markNotificationsRead, retry: () => void reload() };
}
