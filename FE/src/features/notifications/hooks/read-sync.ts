import { notificationsApi } from '../api';

interface ReadListener {
  /** Đánh dấu ngay trên giao diện; không có ids = tất cả. */
  onRead: (ids: string[] | undefined) => void;
  /** BE trả về số chưa đọc thật. */
  onSynced: (unreadCount: number) => void;
  /** Lỗi mạng: lấy lại trạng thái thật từ BE. */
  onFailed: () => void;
}

const listeners = new Set<ReadListener>();

/** Chuông và trang Thông báo cùng hiện một dữ liệu: đánh dấu đã đọc ở một nơi thì nơi kia đổi theo. */
export function subscribeRead(listener: ReadListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function markNotificationsRead(ids?: string[]) {
  listeners.forEach((l) => l.onRead(ids));
  try {
    const unreadCount = await notificationsApi.markRead(ids);
    listeners.forEach((l) => l.onSynced(unreadCount));
  } catch {
    listeners.forEach((l) => l.onFailed());
  }
}
