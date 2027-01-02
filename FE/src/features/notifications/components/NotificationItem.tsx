import { AtSign, Flag, Heart, MessageCircle, type LucideIcon } from 'lucide-react';
import { timeAgo } from '../../posts';
import { Avatar } from '../../../shared/ui';
import { describe, type Notification, type NotificationType } from '../model/notification-schemas';
import styles from './NotificationItem.module.css';

/** Biểu tượng chỉ là phụ: câu chữ luôn nói rõ loại thông báo. */
const TYPE_ICONS: Partial<Record<NotificationType, LucideIcon>> = {
  COMMENT_CREATED: MessageCircle,
  REPLY_CREATED: MessageCircle,
  POST_LIKED: Heart,
  MENTIONED: AtSign,
  REPORT_RESOLVED: Flag,
};

/** Một dòng thông báo, dùng chung cho chuông và trang Thông báo. */
export function NotificationItem({ notification: n, onOpen }: { notification: Notification; onOpen: (n: Notification) => void }) {
  const text = describe(n);
  const Icon = TYPE_ICONS[n.type];
  return (
    <button type="button" className={n.read ? styles.item : `${styles.item} ${styles.unread}`} onClick={() => onOpen(n)}>
      <span className={styles.visual}>
        {n.type === 'REPORT_RESOLVED' ? (
          <span className={styles.system}>
            <Flag size={16} aria-hidden="true" />
          </span>
        ) : (
          <>
            <Avatar name={n.actor?.fullName ?? '?'} src={n.actor?.avatarUrl} className={styles.avatar} />
            {Icon && (
              <span className={styles.typeIcon}>
                <Icon size={12} aria-hidden="true" />
              </span>
            )}
          </>
        )}
      </span>
      <span className={styles.body}>
        <span className={styles.text}>
          {text.actor && <strong>{text.actor}</strong>}
          {text.before}
          <strong>{text.group}</strong>
          {text.after}
        </span>
        <span className={styles.time}>{timeAgo(n.createdAt)}</span>
      </span>
      {!n.read && <span className={styles.dot} role="img" aria-label="Chưa đọc" />}
    </button>
  );
}
