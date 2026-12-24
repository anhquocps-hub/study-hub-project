import { Bookmark, FileText } from 'lucide-react';
import { useState } from 'react';
import { PostCard, PostFormModal, usePosts, useViewer } from '../features/posts';
import { Button, ButtonLink, EmptyState, ErrorState, Skeleton, toast } from '../shared/ui';
import styles from './ProfilePage.module.css';

type Props =
  /** Bài của một người. BE chỉ trả bài người xem được xem (bài cộng đồng: chỉ thành viên, BR-F03-12). */
  | { source: 'author'; authorId: string; authorName: string; isOwner: boolean }
  /** Bài đã lưu của chính mình. Bỏ lưu thì bài rời khỏi danh sách. */
  | { source: 'saved' };

/** Danh sách bài trong tab "Bài viết" / "Đã lưu" của hồ sơ. */
export function ProfilePostList(props: Props) {
  const { viewer, composerAuthor } = useViewer();
  const feed = usePosts('', props.source === 'saved' ? 'saved' : 'feed', props.source === 'author' ? { authorId: props.authorId } : {});
  const { state, retry, posts } = feed;
  const [editing, setEditing] = useState<string | null>(null);
  const editingPost = editing ? (posts.find((post) => post.id === editing) ?? null) : null;
  const canManage = props.source === 'author' && props.isOwner;
  const label = props.source === 'saved' ? 'bài đã lưu' : 'bài viết';

  if (state.status === 'loading')
    return (
      <div className={styles.postList} role="status" aria-label={`Đang tải ${label}`}>
        {[0, 1].map((key) => (
          <div key={key} className={styles.skeletonCard}>
            <Skeleton width="40%" />
            <Skeleton height="48px" />
          </div>
        ))}
      </div>
    );
  if (state.status === 'error') return <ErrorState title={`Không tải được ${label}`} message={state.message} onRetry={retry} />;

  if (posts.length === 0)
    return props.source === 'saved' ? (
      <EmptyState
        icon={<Bookmark size={24} aria-hidden="true" />}
        title="Chưa có bài nào được lưu"
        message="Bấm biểu tượng lưu ở góc dưới mỗi bài viết để giữ lại và đọc sau. Chỉ mình bạn thấy danh sách này."
        action={<ButtonLink to="/">Về bảng tin</ButtonLink>}
      />
    ) : (
      <EmptyState
        icon={<FileText size={24} aria-hidden="true" />}
        title={props.isOwner ? 'Bạn chưa đăng bài nào' : `${props.authorName} chưa có bài viết nào bạn xem được`}
        message={
          props.isOwner
            ? 'Đăng câu hỏi, tài liệu hay lời rủ lập nhóm ở bảng tin; bài sẽ hiện ở đây.'
            : 'Bài trong cộng đồng chỉ hiện khi bạn cũng là thành viên cộng đồng đó.'
        }
        action={props.isOwner ? <ButtonLink to="/" state={{ compose: true }}>Viết bài</ButtonLink> : undefined}
      />
    );

  return (
    <div className={styles.postList}>
      {props.source === 'saved' && <p className={styles.listNote}>Chỉ mình bạn thấy danh sách này.</p>}
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          currentUser={viewer}
          onEdit={canManage ? (item) => setEditing(item.id) : undefined}
          onDelete={
            canManage
              ? async (item) => {
                  await feed.remove(item.id);
                  toast.success('Đã xóa bài viết.');
                }
              : undefined
          }
          onToggleLike={(item) => feed.toggleLike(item.id)}
          onSavedChange={feed.applySaved}
          onRecruitmentAction={canManage ? (item, action) => feed.setRecruitmentStatus(item.id, action) : undefined}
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
        <Button variant="secondary" onClick={() => void feed.loadMore()} isLoading={feed.isLoadingMore} loadingText="Đang tải thêm…">
          Xem thêm
        </Button>
      )}

      {editingPost && (
        <PostFormModal
          post={editingPost}
          author={composerAuthor}
          onSubmit={async (input) => {
            await feed.update(editingPost.id, input);
            toast.success('Đã lưu thay đổi.');
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
