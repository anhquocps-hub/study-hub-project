import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router';
import iconCreate from '../assets/figma/feed-create-post.svg';
import iconFilter from '../assets/figma/feed-filter.svg';
import iconSearchBtn from '../assets/figma/feed-search-btn.svg';
import iconSearch from '../assets/figma/feed-search.svg';
import { PostCard, PostFormModal, usePosts, useViewer } from '../features/posts';
import { AdvancedFilterModal, type SearchFilters } from '../features/search';
import { Avatar, Button, ErrorState, FOCUS_FALLBACK_ATTR, Skeleton } from '../shared/ui';
import styles from './FeedPage.module.css';

/** Học kỳ hiện tại theo năm học VN: tháng 8 trở đi là HK1 của năm học mới. */
function currentTerm(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  if (month >= 8) return `HỌC KỲ 1 • ${year}-${year + 1}`;
  return `HỌC KỲ ${month >= 6 ? 'HÈ' : 2} • ${year - 1}-${year}`;
}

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

  const { fullName, avatarUrl, university: universityShort } = composerAuthor;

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

      <section className={styles.launcher} aria-label="Tạo bài viết nhanh">
        <span className={styles.launcherGlow} aria-hidden="true" />
        <span className={styles.avatarWrap}>
          <Avatar name={fullName || '?'} src={avatarUrl} className={styles.avatar} />
          <span className={styles.online} aria-hidden="true" />
        </span>
        <div className={styles.launcherText}>
          <p className={styles.launcherTitle}>{fullName} ơi, bạn đang tìm teammate hay cần lập nhóm học?</p>
          <p className={styles.launcherSub}>
            {currentTerm()}
            {universityShort && ` • KHÔNG GIAN SINH VIÊN ${universityShort}`}
          </p>
        </div>
        <button type="button" className={styles.primaryBtn} onClick={() => setEditing('new')}>
          <img src={iconCreate} alt="" />
          Tạo bài viết
        </button>
      </section>

      <form className={styles.subjectSearch} role="search" onSubmit={searchSubject} key={subject}>
        <label className={styles.subjectInput}>
          <img src={iconSearch} alt="" className={styles.subjectIcon} />
          <input
            name="subject"
            type="search"
            defaultValue={subject}
            placeholder="Nhập tên môn học, mã học phần (vd: CSDL, Lập trình Web, SE302)..."
            aria-label="Tìm theo môn học hoặc mã học phần"
          />
        </label>
        <button type="submit" className={`${styles.primaryBtn} ${styles.searchBtn}`} aria-label="Tìm môn học">
          <img src={iconSearchBtn} alt="" />
          Tìm môn học
        </button>
      </form>

      <div className={styles.filterBar}>
        {subject ? (
          <p className={styles.filterInfo}>
            Kết quả cho “{subject}”
            <button type="button" onClick={() => setSearchParams({})}>
              Xóa lọc
            </button>
          </p>
        ) : (
          <span />
        )}
        <button type="button" className={styles.filterBtn} onClick={() => setFilterOpen(true)}>
          <img src={iconFilter} alt="" />
          BỘ LỌC NÂNG CAO
        </button>
      </div>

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
              onDelete={(item) => remove(item.id)}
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
          onSubmit={(input) => (editingPost ? update(editingPost.id, input) : create(input))}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
