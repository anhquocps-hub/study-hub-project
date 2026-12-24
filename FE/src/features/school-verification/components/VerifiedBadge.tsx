import { BadgeCheck } from 'lucide-react';
import styles from './SchoolVerification.module.css';

interface VerifiedBadgeProps {
  /** Tên hoặc tên viết tắt của trường, đưa vào nhãn cho trình đọc màn hình. */
  university?: string | null;
  /** Chỉ hiện icon (danh sách thành viên, kết quả tìm kiếm); nhãn vẫn đọc được. */
  compact?: boolean;
}

/** BR-F14-04: huy hiệu "đã xác minh là sinh viên của trường" — icon kèm chữ, không chỉ dựa vào màu. */
export function VerifiedBadge({ university, compact = false }: VerifiedBadgeProps) {
  const label = university ? `Đã xác minh sinh viên ${university}` : 'Đã xác minh trường';
  return (
    <span className={compact ? styles.badgeCompact : styles.badge} title={label}>
      <BadgeCheck size={compact ? 16 : 14} aria-hidden="true" />
      {compact ? <span className={styles.srOnly}>{label}</span> : <span>Đã xác minh</span>}
    </span>
  );
}
