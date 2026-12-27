import { Avatar } from '../../../shared/ui';
import type { ChannelReader } from '../model/chat-schemas';
import styles from './ChatWorkspace.module.css';

const MAX_AVATARS = 5;
/** Q-F13-01: đông hơn ngần này thì chỉ hiện số cho đỡ rối. */
const MAX_LISTED = 20;

/** Ảnh nhỏ của những người đã đọc tới tin cuối trong kênh Space. */
export function ReadReceipts({ readers }: { readers: ChannelReader[] }) {
  if (readers.length === 0) return null;
  if (readers.length > MAX_LISTED) return <SeenLabel text={`Đã xem ${readers.length}`} />;
  const rest = readers.length - MAX_AVATARS;
  return (
    // Khung tin nhắn là vùng aria-live: tắt ở đây để trình đọc màn hình không đọc mỗi lần có người xem
    <div className={styles.readReceipts} aria-live="off" role="group" aria-label={`Đã xem: ${readers.map((r) => r.fullName).join(', ')}`}>
      {readers.slice(0, MAX_AVATARS).map((reader) => (
        <span key={reader.userId} title={reader.fullName} className={styles.readAvatarWrap}>
          {/* Ảnh 16px chỉ đủ chỗ cho một chữ cái: lấy tên gọi thay vì cả họ tên */}
          <Avatar name={reader.fullName.trim().split(/\s+/).pop() ?? ''} src={reader.avatarUrl} className={styles.readAvatar} decorative />
        </span>
      ))}
      {rest > 0 && <span>+{rest}</span>}
    </div>
  );
}

export function SeenLabel({ text = 'Đã xem' }: { text?: string }) {
  return (
    <div className={styles.readReceipts} aria-live="off">
      {text}
    </div>
  );
}
