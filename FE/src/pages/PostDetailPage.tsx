import { Lock } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { lockedCommunityOf, PostCard, PostFormModal, usePost, useViewer } from '../features/posts';
import { SuggestedMembers } from '../features/suggestions';
import { EmptyState, ErrorState, Skeleton, toast } from '../shared/ui';
import styles from './PostDetailPage.module.css';

/** Chi tiết bài viết: thẻ bài + toàn bộ bình luận (mở sẵn). */
export function PostDetailPage() {
  const { postId = '' } = useParams();
  const navigate = useNavigate();
  const { viewer, composerAuthor } = useViewer();
  const { state, retry, post, update, remove, toggleLike, setRecruitmentStatus, patchRecruitment, adjustCommentCount } = usePost(postId);
  const [isEditing, setIsEditing] = useState(false);
  const locked = state.status === 'error' ? lockedCommunityOf(state.error) : null;

  const handleDelete = async () => {
    await remove();
    toast.success('Đã xóa bài viết.');
    void navigate('/', { replace: true });
  };

  return (
    <div className={styles.page}>
      <h1 className={styles.srOnly}>Chi tiết bài viết</h1>
      <nav className={styles.breadcrumb} aria-label="Điều hướng">
        <Link to="/">← Bảng tin</Link>
      </nav>

      {state.status === 'loading' && (
        <div className={styles.skeletonCard} role="status" aria-label="Đang tải bài viết">
          <Skeleton width="40%" />
          <Skeleton height="64px" />
          <Skeleton width="70%" />
        </div>
      )}

      {locked && (
        <EmptyState
          icon={<Lock size={24} aria-hidden="true" />}
          title={`Bài này chỉ dành cho thành viên ${locked.name}`}
          message="Tham gia cộng đồng để xem bài viết và bình luận."
          action={<Link to={`/communities/${locked.id}`}>Xem cộng đồng {locked.name}</Link>}
        />
      )}

      {state.status === 'error' &&
        !locked &&
        (state.httpStatus === 404 ? (
          <ErrorState
            title="Không tìm thấy bài viết"
            message="Bài viết không tồn tại hoặc đã bị tác giả xóa."
            action={<Link to="/">Về bảng tin</Link>}
          />
        ) : (
          <ErrorState title="Không tải được bài viết" message={state.message} onRetry={retry} />
        ))}

      {post && (
        <PostCard
            key={post.id} // đổi bài: tạo lại thẻ để không giữ state (bình luận, hộp thoại) của bài cũ
            post={post}
            currentUser={viewer}
            defaultCommentsOpen
            onEdit={() => setIsEditing(true)}
            onDelete={handleDelete}
            onToggleLike={toggleLike}
            onRecruitmentAction={(_, action) => setRecruitmentStatus(action)}
            onRecruitmentChange={(_, recruitment) => patchRecruitment(recruitment)}
            onCommentCountChange={(_, delta) => adjustCommentCount(delta)}
          />
      )}

      {post?.recruitment?.viewer.isOwner && post.recruitment.status === 'RECRUITING' && <SuggestedMembers key={`goi-y-${post.id}`} post={post} />}

      {post && isEditing && (
        <PostFormModal post={post} author={composerAuthor} onSubmit={async (input) => {
            await update(input);
            toast.success('Đã lưu thay đổi.');
          }} onClose={() => setIsEditing(false)} />
      )}
    </div>
  );
}
