import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import iconFilter from '../assets/figma/feed-filter.svg';
import iconSearch from '../assets/figma/feed-search.svg';
import { PostCard, PostFormModal, usePosts, useViewer } from '../features/posts';
import { AdvancedFilterModal, type SearchFilters } from '../features/search';
import { Avatar, Button, ErrorState, FOCUS_FALLBACK_ATTR, Skeleton, toast } from '../shared/ui';
import styles from './FeedPage.module.css';

/** Bảng tin: danh sách bài viết (phân trang) + tạo/sửa/xóa bài + bình luận. */
export function FeedPage() {
  const { viewer, composerAuthor } = useViewer();
  const [searchParams, setSearchParams] = useSearchParams();
  const subject = searchParams.get('subject') ?? '';
  const feed = usePosts(subject);
  const { state, retry, posts, create, update, remove, toggleLike } = feed;
  const location = useLocation();
  const navigate = useNavigate();
  // null = đóng; 'new' = tạo bài; chuỗi khác = id bài đang sửa (luôn đọc bản mới nhất trong posts)
  const [editing, setEditing] = useState<string | null>(null);
  const editingPost = editing && editing !== 'new' ? (posts.find((post) => post.id === editing) ?? null) : null;
  const [filterOpen, setFilterOpen] = useState(false);

  // Bộ lọc nâng cao mở từ Bảng tin: áp dụng xong chuyển sang trang Tìm kiếm, tab Bài viết
  const openSearch = (filters: SearchFilters) => {
    const params = new URLSearchParams(Object.entries(filters).filter((entry): entry is [string, string] => Boolean(entry[1])));
    void navigate(`/search?${params}`);
  };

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

  const searchSubject = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get('subject')?.toString().trim() ?? '';
    setSearchParams(value ? { subject: value } : {});
  };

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

      <div className={styles.toolbar}>
        <form className={styles.subjectSearch} role="search" onSubmit={searchSubject} key={subject}>
          <img src={iconSearch} alt="" className={styles.subjectIcon} />
          <input
            name="subject"
            type="search"
            defaultValue={subject}
            placeholder="Lọc theo môn học, mã học phần…"
            aria-label="Lọc bảng tin theo môn học hoặc mã học phần (Enter để lọc)"
          />
        </form>
        <button type="button" className={styles.filterBtn} onClick={() => setFilterOpen(true)}>
          <img src={iconFilter} alt="" />
          Bộ lọc nâng cao
        </button>
      </div>

      {subject && (
        <p className={styles.filterInfo}>
          Đang lọc theo “{subject}”
          <button type="button" onClick={() => setSearchParams({})}>
            Xóa lọc
          </button>
        </p>
      )}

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
              {subject ? 'Chưa có bài viết nào cho môn học này.' : 'Chưa có bài viết nào. Hãy là người đầu tiên đăng bài!'}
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

      {filterOpen && (
        <AdvancedFilterModal
          tab="posts"
          value={subject ? { subject } : {}}
          onApply={openSearch}
          onClose={() => setFilterOpen(false)}
        />
      )}

      {(editing === 'new' || editingPost) && (
        <PostFormModal
          post={editingPost}
          author={composerAuthor}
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
