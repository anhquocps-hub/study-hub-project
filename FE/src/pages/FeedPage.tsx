import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { usePostCommunities } from '../features/communities';
import { PostCard, PostFormModal, usePosts, useViewer } from '../features/posts';
import { SuggestedGroups } from '../features/suggestions';
import { Avatar, Button, ErrorState, FOCUS_FALLBACK_ATTR, Skeleton, toast } from '../shared/ui';
import styles from './FeedPage.module.css';

/** Bảng tin: danh sách bài viết (phân trang) + tạo/sửa/xóa bài + bình luận. */
export function FeedPage() {
  const { viewer, composerAuthor } = useViewer();
  // Tìm/lọc bài làm ở trang Khám phá (mở từ ô tìm kiếm trên header); Bảng tin chỉ hiện bài mới nhất
  const feed = usePosts('');
  const { state, retry, posts, create, update, remove, toggleLike } = feed;
  const postCommunities = usePostCommunities();
  const location = useLocation();
  const navigate = useNavigate();
  // null = đóng; 'new' = tạo bài; chuỗi khác = id bài đang sửa (luôn đọc bản mới nhất trong posts)
  const [editing, setEditing] = useState<string | null>(null);
  const editingPost = editing && editing !== 'new' ? (posts.find((post) => post.id === editing) ?? null) : null;
  const { fullName, avatarUrl } = composerAuthor;
  // Tên gọi tiếng Việt là từ cuối: "Nguyễn Thị Lan" → "Lan".
  const givenName = fullName.trim().split(/\s+/).pop() ?? '';

  // Nút "Tạo bài viết" ở thanh bên trái chuyển về đây kèm state compose
  useEffect(() => {
    if ((location.state as { compose?: boolean } | null)?.compose) {
      setEditing('new');
      void navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location, navigate]);


  return (
    <div className={styles.page}>
      <div className={styles.glow} aria-hidden="true" />
      <h1 className={styles.srOnly}>Bảng tin</h1>

      <section className={styles.composer} aria-label="Tạo bài viết nhanh">
        <Avatar name={fullName || '?'} src={avatarUrl} className={styles.avatar} />
        <button type="button" className={styles.composerPrompt} onClick={() => setEditing('new')}>
          {givenName ? `${givenName} ơi, bạn` : 'Bạn'} đang tìm teammate hay cần lập nhóm học?
        </button>
      </section>

      <SuggestedGroups />

      {state.status === 'loading' && (
        <div className={styles.list} role="status" aria-label="Đang tải bài viết">
          {[0, 1].map((key) => (
            <div key={key} className={styles.skeletonCard}>
              <Skeleton width="40%" />
              <Skeleton height="48px" />
              <Skeleton width="70%" />
            </div>
          ))}
        </div>
      )}
      {state.status === 'error' && (
        <ErrorState title="Không tải được bảng tin" message={state.message} onRetry={retry} />
      )}
      {state.status === 'success' && (
        <div className={styles.list} tabIndex={-1} aria-label="Danh sách bài viết" {...{ [FOCUS_FALLBACK_ATTR]: '' }}>
          {posts.length === 0 && (
            <p className={styles.empty}>
              Chưa có bài viết nào. Hãy là người đầu tiên đăng bài!
            </p>
          )}
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              currentUser={viewer}
              onEdit={(item) => setEditing(item.id)}
              onDelete={async (item) => {
                await remove(item.id);
                toast.success('Đã xóa bài viết.');
              }}
              onToggleLike={(item) => toggleLike(item.id)}
              onRecruitmentAction={(item, action) => feed.setRecruitmentStatus(item.id, action)}
              onRecruitmentChange={(item, recruitment) => feed.patchRecruitment(item.id, recruitment)}
              onCommentCountChange={(item, delta) => feed.adjustCommentCount(item.id, delta)}
            />
          ))}
          {feed.loadMoreError && (
            <p className={styles.loadMoreError} role="alert">
              {feed.loadMoreError}
            </p>
          )}
          {feed.hasMore && (
            <Button
              variant="secondary"
              className={styles.loadMore}
              onClick={() => void feed.loadMore()}
              isLoading={feed.isLoadingMore}
              loadingText="Đang tải thêm…"
            >
              Xem thêm bài viết
            </Button>
          )}
          {!feed.hasMore && posts.length > 0 && <p className={styles.endOfFeed}>Bạn đã xem hết bài viết.</p>}
        </div>
      )}


      {(editing === 'new' || editingPost) && (
        <PostFormModal
          post={editingPost}
          author={composerAuthor}
          communities={postCommunities.communities}
          searchCommunityMembers={postCommunities.searchMembers}
          onSubmit={async (input) => {
            if (editingPost) {
              await update(editingPost.id, input);
              toast.success('Đã lưu thay đổi.');
            } else {
              await create(input);
              toast.success('Đã đăng bài viết.');
            }
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
