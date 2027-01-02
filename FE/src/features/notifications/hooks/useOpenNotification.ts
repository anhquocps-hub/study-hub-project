import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { targetOf, type Notification } from '../model/notification-schemas';
import { markNotificationsRead } from './read-sync';

/** Bấm một thông báo: đánh dấu đã đọc rồi đi tới nơi liên quan. */
export function useOpenNotification() {
  const navigate = useNavigate();
  return useCallback(
    (n: Notification) => {
      if (!n.read) void markNotificationsRead([n.id]);
      // fromNotification: bài đã bị xóa thì trang bài báo "Nội dung không còn nữa" (BR-F11b-06)
      void navigate(targetOf(n), { state: { fromNotification: true } });
    },
    [navigate],
  );
}
