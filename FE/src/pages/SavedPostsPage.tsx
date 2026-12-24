import { Bookmark } from 'lucide-react';
import { PostCard, usePosts, useViewer } from '../features/posts';
import { Button, ButtonLink, EmptyState, ErrorState, FOCUS_FALLBACK_ATTR, Skeleton } from '../shared/ui';
import styles from './FeedPage.module.css';
import savedStyles from './SavedPostsPage.module.css';

/** /saved: bài đã lưu để xem lại, lưu gần nhất trước. Bỏ lưu thì bài rời khỏi danh sách. */
export function SavedPostsPage() {
  const { viewer } = useViewer();
  const saved = usePosts('', 'saved');
  const { state, retry, posts } = saved;

  return (
    <div className={styles.page}>
      <header className={savedStyles.header}>
        <h1 className={savedStyles.title}>Đã lưu</h1>
        <p className={savedStyles.subtitle}>Bài viết bạn đã lưu để xem lại. Chỉ mình bạn thấy danh sách này.</p>
      </header>

      {state.status === 'loading' && (
        <div className={styles.list} role="status" aria-label="Đang tải bài đã lưu">
          {[0, 1].map((key) => (
            <div key={key} className={styles.skeletonCard}>
              <Skeleton width="40%" />
              <Skeleton height="48px" />
              <Skeleton width="70%" />
            </div>
          ))}
        </div>
      )}
      {state.status === 'error' && <ErrorState title="Không tải được bài đã lưu" message={state.message} onRetry={retry} />}
      {state.status === 'success' && posts.length === 0 && (
        <EmptyState
          icon={<Bookmark size={24} aria-hidden="true" />}
          title="Chưa có bài nào được lưu"
          message="Bấm biểu tượng lưu ở góc dưới mỗi bài viết để giữ lại và đọc sau."
          action={<ButtonLink to="/">Về bảng tin</ButtonLink>}
        />
      )}
      {state.status === 'success' && posts.length > 0 && (
        <div className={styles.list} tabIndex={-1} aria-label="Danh sách bài đã lưu" {...{ [FOCUS_FALLBACK_ATTR]: '' }}>
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={viewer}
              onToggleLike={(item) => saved.toggleLike(item.id)}
              onSavedChange={saved.applySaved}
              onRecruitmentChange={(item, recruitment) => saved.patchRecruitment(item.id, recruitment)}
              onCommentCountChange={(item, delta) => saved.adjustCommentCount(item.id, delta)}
            />
          ))}
          {saved.loadMoreError && (
            <p className={styles.loadMoreError} role="alert">
              {saved.loadMoreError}
            </p>
          )}
          {saved.hasMore && (
            <Button
              variant="secondary"
              className={styles.loadMore}
              onClick={() => void saved.loadMore()}
              isLoading={saved.isLoadingMore}
              loadingText="Đang tải thêm…"
            >
              Xem thêm
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
