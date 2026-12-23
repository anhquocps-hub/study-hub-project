import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import { ConfirmDialog, useStackedTable } from '../../../shared/ui';
import { adminApi } from '../api';
import { notifyAdminChanged } from '../hooks/admin-refresh';
import { useCursorList } from '../hooks/useCursorList';
import { POST_TYPE_LABELS, type AdminPost, type AdminPostType, type PostQuery } from '../model/admin-schemas';
import styles from './Admin.module.css';
import { AdminHeader, ListEmpty, ListError, ListSkeleton, LoadMoreRow, Pill, shortDateTime, StatusTabs } from './AdminParts';

const POST_TYPES = Object.keys(POST_TYPE_LABELS) as AdminPostType[];

function readQuery(params: URLSearchParams): PostQuery {
  const status = params.get('status');
  const type = params.get('type');
  return {
    q: params.get('q') ?? '',
    type: POST_TYPES.find((t) => t === type) ?? '',
    status: status === 'VISIBLE' || status === 'REMOVED' ? status : '',
    reported: params.get('reported') === 'true',
  };
}

/** Ô tìm kiếm: gõ xong 400 ms mới ghi lên URL để không gọi API theo từng phím. */
function SearchBox({ value, onCommit }: { value: string; onCommit: (value: string) => void }) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => onCommit(text), 400);
    return () => clearTimeout(timer);
  }, [text, value, onCommit]);
  return (
    <input
      type="search"
      className={styles.search}
      aria-label="Tìm bài viết"
      placeholder="Tìm theo tiêu đề, nội dung hoặc tên tác giả…"
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  );
}

/** Trang "Quản lý bài & Kiểm duyệt" (US-F12-04, BR-F12-10). Bộ lọc trên URL: ?q=&type=&status=&reported=. */
export function PostModeration() {
  const tableRef = useStackedTable();
  const [params, setParams] = useSearchParams();
  const query = readQuery(params);
  const list = useCursorList<AdminPost>(JSON.stringify(query), (cursor, signal) => adminApi.listPosts({ ...query, cursor }, signal));
  const [pending, setPending] = useState<AdminPost | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setParam = (key: string, value: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });

  const toggle = async (post: AdminPost) => {
    setBusy(true);
    setError(null);
    try {
      list.replace(await adminApi.setPostRemoved(post.id, !post.removedAt));
      setPending(null);
      notifyAdminChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const items = list.state.status === 'success' ? list.state.items : [];

  return (
    <div className={styles.page}>
      <AdminHeader
        title="Quản lý bài & Kiểm duyệt"
        description="Tìm bài vi phạm và gỡ khỏi hệ thống. Bài đã gỡ không còn trên bảng tin hay tìm kiếm, và có thể khôi phục."
      />
      <div className={styles.toolbar}>
        <SearchBox value={query.q} onCommit={(value) => setParam('q', value.trim() || null)} />
        <StatusTabs
          label="Lọc theo trạng thái bài"
          value={query.status}
          onChange={(value) => setParam('status', value || null)}
          options={[
            { value: '', label: 'Tất cả' },
            { value: 'VISIBLE', label: 'Đang hiển thị' },
            { value: 'REMOVED', label: 'Đã gỡ' },
          ]}
        />
        <select className={styles.select} aria-label="Lọc theo loại bài" value={query.type} onChange={(event) => setParam('type', event.target.value || null)}>
          <option value="">Mọi loại bài</option>
          {POST_TYPES.map((t) => (
            <option key={t} value={t}>
              {POST_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <label className={styles.checkbox}>
          <input type="checkbox" checked={query.reported} onChange={(event) => setParam('reported', event.target.checked ? 'true' : null)} />
          Chỉ bài đang bị báo cáo
        </label>
      </div>

      <section className={styles.tableCard}>
        {list.state.status === 'loading' && <ListSkeleton label="Đang tải bài viết" />}
        {list.state.status === 'error' && <ListError title="Không tải được bài viết" message={list.state.message} onRetry={list.retry} />}
        {list.state.status === 'success' &&
          (items.length === 0 ? (
            <ListEmpty title="Không có bài viết phù hợp" hint="Thử đổi từ khóa hoặc bỏ bớt bộ lọc." />
          ) : (
            <>
              <div className={styles.tableScroll}>
                <table ref={tableRef} className={styles.table} aria-label="Danh sách bài viết">
                  <thead>
                    <tr>
                      <th scope="col">Bài viết</th>
                      <th scope="col">Tác giả</th>
                      <th scope="col">Cộng đồng</th>
                      <th scope="col" className={styles.num}>
                        Thích
                      </th>
                      <th scope="col" className={styles.num}>
                        Bình luận
                      </th>
                      <th scope="col" className={styles.num}>
                        Báo cáo
                      </th>
                      <th scope="col">Đăng lúc</th>
                      <th scope="col" data-label="">
                        <span className={styles.srOnly}>Thao tác</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((post) => (
                      <tr key={post.id}>
                        <td>
                          <div className={styles.cellMain}>
                            {post.removedAt ? (
                              <span className={styles.cellTitle}>{post.title ?? POST_TYPE_LABELS[post.type]}</span>
                            ) : (
                              <Link to={`/posts/${post.id}`} className={styles.cellTitle} target="_blank" rel="noreferrer">
                                {post.title ?? POST_TYPE_LABELS[post.type]}
                              </Link>
                            )}
                            <span className={styles.clamp}>{post.content}</span>
                            <span>
                              <Pill>{POST_TYPE_LABELS[post.type]}</Pill> {post.removedAt && <Pill tone="red">Đã gỡ {shortDateTime(post.removedAt)}</Pill>}
                            </span>
                          </div>
                        </td>
                        <td className={styles.nowrap}>
                          {post.author.fullName}
                          {post.authorStatus === 'BANNED' && (
                            <>
                              {' '}
                              <Pill tone="red">Bị khóa</Pill>
                            </>
                          )}
                        </td>
                        <td>{post.community?.name ?? '—'}</td>
                        <td className={styles.num}>{post.likeCount}</td>
                        <td className={styles.num}>{post.commentCount}</td>
                        <td className={styles.num}>{post.openReportCount > 0 ? <Pill tone="red">{post.openReportCount}</Pill> : 0}</td>
                        <td className={styles.nowrap}>{shortDateTime(post.createdAt)}</td>
                        <td>
                          <div className={styles.rowActions}>
                            {post.removedAt ? (
                              <button type="button" className={`${styles.textBtn} ${styles.textBtnPrimary}`} disabled={busy} onClick={() => void toggle(post)}>
                                Khôi phục
                              </button>
                            ) : (
                              <button
                                type="button"
                                className={`${styles.textBtn} ${styles.textBtnDanger}`}
                                disabled={busy}
                                onClick={() => {
                                  setError(null);
                                  setPending(post);
                                }}
                                aria-label={`Gỡ bài của ${post.author.fullName}`}
                              >
                                Gỡ bài
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {error && !pending && (
                <p className={`${styles.error} ${styles.tableError}`} role="alert">
                  {error}
                </p>
              )}
              <LoadMoreRow hasMore={Boolean(list.state.nextCursor)} loading={list.loadingMore} error={list.moreError} onMore={() => void list.loadMore()} />
            </>
          ))}
      </section>

      {pending && (
        <ConfirmDialog
          title="Gỡ bài viết?"
          message={`Bài của ${pending.author.fullName} sẽ biến mất khỏi bảng tin, tìm kiếm và trang chi tiết. Bạn có thể khôi phục sau.`}
          confirmLabel="Gỡ bài"
          isBusy={busy}
          error={error}
          onConfirm={() => void toggle(pending)}
          onCancel={() => setPending(null)}
        />
      )}
    </div>
  );
}
