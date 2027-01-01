import { useId, useState, type ReactNode } from 'react';
import type { AsyncState } from '../../../shared/hooks/use-async-data';
import { Button, Skeleton } from '../../../shared/ui';
import styles from './SuggestionSection.module.css';

const COLLAPSED = 3;
/** Số gợi ý xin từ API: "Xem thêm" mở đủ mà không phải tải lại. */
export const SUGGESTION_LIMIT = 6;

interface SuggestionSectionProps<T> {
  title: string;
  /** Neo để liên kết từ nơi khác nhảy tới. */
  id?: string;
  state: AsyncState<{ items: T[] }>;
  onRetry: () => void;
  renderItem: (item: T) => ReactNode;
  /** Hiện khi tải xong mà không có gợi ý nào. */
  empty: ReactNode;
}

/** Khung chung của hai mục gợi ý: tiêu đề, đang tải, lỗi, lưới thẻ và "Xem thêm". */
export function SuggestionSection<T>({ title, id, state, onRetry, renderItem, empty }: SuggestionSectionProps<T>) {
  const [isExpanded, setIsExpanded] = useState(false);
  const titleId = useId();
  const listId = useId();
  const items = state.status === 'success' ? state.data.items : [];

  return (
    <section id={id} className={styles.section} aria-labelledby={titleId}>
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        {items.length > COLLAPSED && (
          <Button
            variant="ghost"
            aria-expanded={isExpanded}
            aria-controls={listId}
            onClick={() => setIsExpanded((value) => !value)}
          >
            {isExpanded ? 'Thu gọn' : 'Xem thêm'}
          </Button>
        )}
      </div>

      {state.status === 'loading' && (
        <div className={styles.grid} role="status" aria-label="Đang tải gợi ý">
          {[0, 1, 2].map((key) => (
            <div key={key} className={styles.card}>
              <Skeleton width="50%" />
              <Skeleton width="80%" />
              <Skeleton height="40px" />
            </div>
          ))}
        </div>
      )}
      {state.status === 'error' && (
        <div className={styles.panel} role="alert">
          <p className={styles.panelText}>Không tải được gợi ý. {state.message}</p>
          <Button variant="secondary" onClick={onRetry}>
            Thử lại
          </Button>
        </div>
      )}
      {state.status === 'success' && items.length === 0 && empty}
      {items.length > 0 && (
        <ul id={listId} className={styles.grid}>
          {items.slice(0, isExpanded ? SUGGESTION_LIMIT : COLLAPSED).map(renderItem)}
        </ul>
      )}
    </section>
  );
}
