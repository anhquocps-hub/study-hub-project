// Mock thông báo, dùng khi VITE_USE_MOCK_API=true. Cùng chữ ký hàm với notifications-api.ts.
import { ApiError } from '../../../services/http-client';
import { mockDb } from '../../../test/mock-db';
import type { Notification, NotificationPage } from '../model/notification-schemas';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

let items: Notification[] = [
  {
    id: 'n-1', type: 'JOIN_REQUEST_CREATED', actor: { id: 'u-khai', fullName: 'Đỗ Quang Khải', avatarUrl: null },
    postId: 'post-expense-tracker', spaceId: null, communityId: null, commentId: null, excerpt: null, count: null, groupName: 'Expense Tracker', read: false, createdAt: minutesAgo(5),
  },
  {
    id: 'n-2', type: 'JOIN_REQUEST_ACCEPTED', actor: { id: 'u-tuan', fullName: 'Trần Minh Tuấn', avatarUrl: null },
    postId: 'post-on-thi-csdl', spaceId: 'on-thi-csdl', communityId: null, commentId: null, excerpt: null, count: null, groupName: 'Cơ sở dữ liệu · DB01', read: true, createdAt: minutesAgo(180),
  },
];

const unread = () => items.filter((n) => !n.read).length;

export async function listNotifications(signal?: AbortSignal): Promise<NotificationPage> {
  await mockDb.delay(200);
  signal?.throwIfAborted();
  if (!mockDb.session.getUserId()) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  return { items: items.map((n) => ({ ...n })), nextCursor: null, unreadCount: unread() };
}

export async function markRead(ids?: string[]) {
  await mockDb.delay(100);
  items = items.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n));
  return unread();
}

type Listener = (n: Notification, unreadCount: number) => void;
const listeners = new Set<Listener>();

/** Mock không có socket: test đẩy thông báo bằng emitMockNotification. */
export function subscribeNotifications(onNew: Listener, _onReconnect: () => void) {
  listeners.add(onNew);
  return () => {
    listeners.delete(onNew);
  };
}

/** Cho test: giả lập BE đẩy NOTIFICATION_CREATED qua socket. */
export function emitMockNotification(n: Notification) {
  items = [n, ...items];
  listeners.forEach((listener) => listener({ ...n }, unread()));
}

/** Cho test: đặt lại dữ liệu mẫu. */
export function resetMockNotifications(next: Notification[]) {
  items = next;
}
