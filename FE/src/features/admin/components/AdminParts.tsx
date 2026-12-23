import type { ReactNode } from 'react';
import { Button, ErrorState, Skeleton } from '../../../shared/ui';
import styles from './Admin.module.css';

export function AdminHeader({ eyebrow, title, description, actions }: { eyebrow: string; title: string; description: string; actions?: ReactNode }) {
  return (
    <header className={styles.header}>
      <div className={styles.titleBlock}>
        <span className={styles.eyebrow}>{eyebrow}</span>
        <h1 className={styles.title}>{title}</h1>
        <p className={styles.description}>{description}</p>
      </div>
      {actions}
    </header>
  );
}

/** Nhóm nút lọc trạng thái kèm số đếm. Dùng aria-pressed để trình đọc màn hình biết nút nào đang chọn. */
export function StatusTabs<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: { value: V; label: string; count?: number }[];
  onChange: (value: V) => void;
}) {
  return (
    <div className={styles.tabs} role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value || 'all'}
          type="button"
          className={option.value === value ? `${styles.tab} ${styles.tabActive}` : styles.tab}
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {option.count !== undefined && <span className={styles.tabCount}>{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function ListSkeleton({ label }: { label: string }) {
  return (
    <div className={styles.skeletonList} role="status" aria-label={label}>
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} height="52px" />
      ))}
    </div>
  );
}

export function ListEmpty({ title, hint }: { title: string; hint: string }) {
  return (
    <div className={styles.empty}>
      <p className={styles.emptyTitle}>{title}</p>
      <p className={styles.muted}>{hint}</p>
    </div>
  );
}

export function ListError({ title, message, onRetry }: { title: string; message: string; onRetry: () => void }) {
  return <ErrorState title={title} message={message} onRetry={onRetry} />;
}

export function LoadMoreRow({ hasMore, loading, error, onMore }: { hasMore: boolean; loading: boolean; error: string | null; onMore: () => void }) {
  if (!hasMore && !error) return null;
  return (
    <div className={styles.loadMore}>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {hasMore && (
        <Button variant="secondary" onClick={onMore} isLoading={loading}>
          Xem thêm
        </Button>
      )}
    </div>
  );
}

export function Pill({ tone, children }: { tone?: 'red' | 'green' | 'amber' | 'purple'; children: ReactNode }) {
  return <span className={tone ? `${styles.pill} ${styles[`pill_${tone}`]}` : styles.pill}>{children}</span>;
}

/** "23/12 14:05" theo giờ máy người xem. */
export function shortDateTime(iso: string): string {
  return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
