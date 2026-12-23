import { TEMP_BAN_DAYS } from '../model/admin-user-schemas';
import styles from './UserDirectory.module.css';

interface BulkActionBarProps {
  count: number;
  onTempBan: () => void;
  onClear: () => void;
  /** Kết quả lần thao tác hàng loạt gần nhất (BR-F12-18). */
  result: string | null;
}

/** Thanh thao tác hàng loạt, hiện khi có hàng được chọn hoặc vừa có kết quả. */
export function BulkActionBar({ count, onTempBan, onClear, result }: BulkActionBarProps) {
  if (count === 0 && !result) return null;
  return (
    <div className={styles.bulkBar} role="region" aria-label="Thao tác hàng loạt">
      <p className={styles.bulkInfo}>
        {count > 0 ? (
          <>
            <span className={styles.bulkCount}>Đã chọn: {count} tài khoản</span>
            <span aria-hidden="true">|</span>
            <span>Thao tác nhanh cho hàng loạt:</span>
          </>
        ) : (
          <span role="status">{result}</span>
        )}
      </p>
      {count > 0 && (
        <div className={styles.bulkActions}>
          <button type="button" className={styles.bulkButton} onClick={onClear}>
            Bỏ chọn
          </button>
          <button type="button" className={`${styles.bulkButton} ${styles.bulkDanger}`} onClick={onTempBan}>
            Khóa tạm thời {TEMP_BAN_DAYS} ngày
          </button>
        </div>
      )}
    </div>
  );
}
