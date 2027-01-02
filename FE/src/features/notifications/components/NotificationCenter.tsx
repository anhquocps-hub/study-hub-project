import { Bell } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { Button, EmptyState, ErrorState, Skeleton } from '../../../shared/ui';
import { markNotificationsRead } from '../hooks/read-sync';
import { useNotificationList } from '../hooks/useNotificationList';
import { useOpenNotification } from '../hooks/useOpenNotification';
import styles from './NotificationCenter.module.css';
import { NotificationItem } from './NotificationItem';

/** Toàn bộ thông báo: lọc chưa đọc, cuộn tới cuối thì tải thêm. */
export function NotificationCenter() {
  const [params, setParams] = useSearchParams();
  const unreadOnly = params.get('filter') === 'unread';
  const { state, retry, items, unreadCount, hasMore, isLoadingMore, loadMoreError, loadMore } = useNotificationList(unreadOnly);
  const open = useOpenNotification();
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const target = moreRef.current;
    // Lỗi thì dừng tự tải, chờ người dùng bấm lại, để không gọi BE liên tục
    if (!target || !hasMore || isLoadingMore || loadMoreError || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) void loadMore();
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [hasMore, isLoadingMore, loadMoreError, loadMore]);

  const filterButton = (label: string, unread: boolean) => (
    <button
      type="button"
      className={styles.filter}
      aria-pressed={unreadOnly === unread}
      onClick={() => setParams(unread ? { filter: 'unread' } : {}, { replace: true })}
    >
      {label}
    </button>
  );

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Thông báo</h1>
        <Button variant="secondary" disabled={unreadCount === 0} onClick={() => void markNotificationsRead()}>
          Đánh dấu tất cả đã đọc
        </Button>
      </header>
      <div className={styles.filters} role="group" aria-label="Lọc thông báo">
        {filterButton('Tất cả', false)}
        {filterButton(unreadCount > 0 ? `Chưa đọc (${unreadCount})` : 'Chưa đọc', true)}
      </div>

      {state.status === 'loading' && (
        <div className={styles.skeletons} role="status" aria-label="Đang tải thông báo">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} height="56px" />
          ))}
        </div>
      )}
      {state.status === 'error' && <ErrorState title="Không tải được thông báo" message={state.message} onRetry={retry} />}
      {state.status === 'success' && items.length === 0 && !hasMore && (
        <EmptyState
          icon={<Bell size={24} aria-hidden="true" />}
          title={unreadOnly ? 'Bạn đã đọc hết thông báo' : 'Chưa có thông báo nào'}
          message={unreadOnly ? undefined : 'Khi có người bình luận, thích bài hoặc mời bạn vào nhóm, thông báo sẽ hiện ở đây.'}
        />
      )}
      {state.status === 'success' && items.length > 0 && (
        <ul className={styles.list} aria-label="Danh sách thông báo">
          {items.map((n) => (
            <li key={n.id}>
              <NotificationItem notification={n} onOpen={open} />
            </li>
          ))}
        </ul>
      )}
      {state.status === 'success' && hasMore && (
        <div className={styles.more} ref={moreRef}>
          {loadMoreError && (
            <p className={styles.error} role="alert">
              {loadMoreError}
            </p>
          )}
          <Button variant="secondary" isLoading={isLoadingMore} loadingText="Đang tải…" onClick={() => void loadMore()}>
            {loadMoreError ? 'Thử lại' : 'Xem thêm thông báo'}
          </Button>
        </div>
      )}
    </div>
  );
}
