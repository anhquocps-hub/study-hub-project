import { IconDownload } from '../../../shared/ui';
import { formatCount } from '../model/format';
import styles from './UserDirectory.module.css';

interface DirectoryHeaderProps {
  total: number | null;
  onExport: () => void;
  isExporting: boolean;
  exportError: string | null;
}

/** Tiêu đề trang và nút Xuất CSV (BR-F12-17). */
export function DirectoryHeader({ total, onExport, isExporting, exportError }: DirectoryHeaderProps) {
  return (
    <header className={styles.pageHeader}>
      <div className={styles.titleBlock}>
        <h1 className={styles.pageTitle}>
          Quản lý người dùng
        </h1>
        <p className={styles.pageDescription}>
          <strong className={styles.totalCount}>{total === null ? '…' : formatCount(total)}</strong> tài khoản trên
          UniSpace: vai trò, lịch sử vi phạm và trạng thái hoạt động.
        </p>
      </div>
      <div className={styles.globalActions}>
        <button type="button" className={styles.ghostButton} onClick={onExport} disabled={isExporting || total === 0} aria-busy={isExporting || undefined}>
          <IconDownload size={16} />
          {isExporting ? 'Đang xuất…' : 'Xuất CSV'}
        </button>
        {exportError && (
          <p className={styles.exportError} role="alert">
            {exportError}
          </p>
        )}
      </div>
    </header>
  );
}
