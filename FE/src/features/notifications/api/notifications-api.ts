// Gọi API thông báo thật của BE (F11).
import { request } from '../../../services/http-client';
import { onUserEvent } from '../../chat';
import { notificationPageSchema, notificationSchema, unreadSchema, type Notification } from '../model/notification-schemas';

/** GET /me/notifications → { items, nextCursor, unreadCount } */
export async function listNotifications(signal?: AbortSignal) {
  return notificationPageSchema.parse(await request('/me/notifications?limit=20', { signal }));
}

/** POST /me/notifications/read — không truyền ids = đánh dấu tất cả. */
export async function markRead(ids?: string[]) {
  return unreadSchema.parse(await request('/me/notifications/read', { method: 'POST', body: JSON.stringify(ids ? { ids } : {}) })).unreadCount;
}

/** Nghe thông báo mới (socket `NOTIFICATION_CREATED`) và lần kết nối lại (để tải lại phần bị lỡ). */
export function subscribeNotifications(onNew: (n: Notification, unreadCount: number) => void, onReconnect: () => void) {
  const offNew = onUserEvent('NOTIFICATION_CREATED', (payload) => {
    const parsed = notificationSchema.safeParse((payload as { notification?: unknown }).notification);
    const unread = (payload as { unreadCount?: unknown }).unreadCount;
    if (parsed.success && typeof unread === 'number') onNew(parsed.data, unread);
  });
  const offConnect = onUserEvent('connect', onReconnect);
  return () => {
    offNew();
    offConnect();
  };
}
