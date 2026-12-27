import { Avatar } from '../../../shared/ui';
import type { Reader } from '../model/chat-schemas';
import styles from './ChatWorkspace.module.css';

const MAX_AVATARS = 5;
/** BR-F13-08: đông hơn ngần này thì chỉ hiện số. */
const MAX_LISTED = 20;

/** Tin nhắn riêng: "Đã xem" dưới tin cuối của mình. */
export function SeenLabel() {
  return <p className={styles.seen}>Đã xem</p>;
}

/** Kênh Space: ảnh những người đã đọc tới tin cuối. */
export function ReadReceipts({ readers }: { readers: Reader[] }) {
  if (readers.length === 0) return null;
  if (readers.length > MAX_LISTED) return <p className={styles.seen}>Đã xem {readers.length}</p>;
  const rest = readers.slice(MAX_AVATARS);
  return (
    <div className={styles.seen} role="group" aria-label={`Đã xem: ${readers.map((r) => r.fullName).join(', ')}`}>
      {readers.slice(0, MAX_AVATARS).map((reader) => (
        <span key={reader.id} title={reader.fullName}>
          <Avatar name={reader.fullName} src={reader.avatarUrl} className={styles.seenAvatar} decorative />
        </span>
      ))}
      {rest.length > 0 && <span title={rest.map((r) => r.fullName).join(', ')}>+{rest.length}</span>}
    </div>
  );
}
