import { Pin } from 'lucide-react';
import { useEffect, useState } from 'react';
import iconSend from '../../../assets/figma/chat-send.svg';
import { getErrorMessage } from '../../../services/http-client';
import { FOCUS_FALLBACK_ATTR, Skeleton, toast } from '../../../shared/ui';
import { useCommentThread } from '../hooks/useCommentThread';
import { useFocusedComment, type CommentFocusRequest } from '../hooks/useFocusedComment';
import { MAX_PINNED_COMMENTS, type Comment } from '../model/comment-schemas';
import { CommentComposer } from './CommentComposer';
import { CommentItem, type CommentViewer } from './CommentItem';
import styles from './Comments.module.css';

interface CommentSectionProps {
  postId: string;
  /** null = chưa đăng nhập: chỉ xem, không có ô bình luận. */
  currentUser: CommentViewer | null;
  /** Số bình luận của bài thay đổi (+1 khi thêm, -n khi xóa kèm phản hồi). */
  onCountChange: (delta: number) => void;
  /** Tác giả bài: người này được ghim tối đa 3 bình luận gốc. */
  postAuthorId?: string;
  /** Mở từ thông báo: cuộn tới và tô sáng bình luận này. */
  focusRequest?: CommentFocusRequest;
}

/** Phần bình luận dưới bài viết: ô viết bình luận, danh sách bình luận gốc (phân trang) và phản hồi. */
export function CommentSection({ postId, currentUser, onCountChange, postAuthorId, focusRequest }: CommentSectionProps) {
  const thread = useCommentThread(postId, null, true);
  const focused = useFocusedComment(postId, focusRequest);
  const focus = focused.status === 'ready' ? focused.focus : undefined;
  const canPin = currentUser !== null && currentUser.id === postAuthorId;
  const pinFull = thread.pinned.length >= MAX_PINNED_COMMENTS;
  // Ghim / bỏ ghim làm bình luận đổi chỗ (gắn lại vào DOM): đưa focus về nút ghim của nó
  const [movedId, setMovedId] = useState<string | null>(null);

  useEffect(() => {
    if (focus && thread.status === 'success') void thread.reveal(focus.root);
    // Chỉ chạy khi có bình luận cần mở mới hoặc luồng vừa tải xong, không chạy lại khi danh sách đổi
  }, [focus, thread.status]);

  const togglePin = async (comment: Comment) => {
    const pin = comment.pinnedAt === null;
    try {
      await thread.setPinned(comment.id, pin);
      setMovedId(comment.id);
      toast.success(pin ? 'Đã ghim bình luận lên đầu.' : 'Đã bỏ ghim bình luận.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const handleCreate = async (content: string) => {
    await thread.create(content);
    onCountChange(1);
  };

  const handleDelete = async (comment: Comment) => {
    const removed = await thread.remove(comment.id);
    onCountChange(-removed);
  };

  const handleRepliesChange = (commentId: string, delta: number) => {
    thread.adjustReplyCount(commentId, delta);
    onCountChange(delta);
  };

  return (
    <section className={styles.section} aria-label="Bình luận">
      {currentUser && thread.status === 'success' && (
        <CommentComposer
          label="Viết bình luận"
          placeholder="Viết bình luận…"
          submitLabel="Gửi bình luận"
          submitIcon={iconSend}
          viewer={currentUser}
          onSubmit={handleCreate}
        />
      )}

      {focused.status === 'gone' && (
        <p className={styles.gone} role="status">
          Nội dung không còn nữa. Bình luận này đã bị xóa.
        </p>
      )}

      {thread.status === 'loading' && (
        <div className={styles.list} role="status" aria-label="Đang tải bình luận">
          {[0, 1].map((key) => (
            <div key={key} className={styles.skeletonRow}>
              <Skeleton width="32px" height="32px" />
              <Skeleton width="60%" height="40px" />
            </div>
          ))}
        </div>
      )}

      {thread.status === 'error' && (
        <p className={styles.error} role="alert">
          Không tải được bình luận. {thread.error}{' '}
          <button type="button" className={styles.linkBtn} onClick={thread.retry}>
            Thử lại
          </button>
        </p>
      )}

      {thread.status === 'success' && thread.pinned.length > 0 && (
        <div className={styles.pinned} role="group" aria-labelledby={`pinned-${postId}`}>
          <p id={`pinned-${postId}`} className={styles.pinnedTitle}>
            <Pin size={14} aria-hidden="true" />
            Bình luận đã ghim
            {canPin && (
              <span className={styles.pinnedCount}>
                {thread.pinned.length}/{MAX_PINNED_COMMENTS}
                {pinFull && ' · bỏ ghim một bình luận để ghim bình luận khác'}
              </span>
            )}
          </p>
          {thread.pinned.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              currentUser={currentUser}
              onUpdate={thread.update}
              onDelete={handleDelete}
              onRepliesChange={(delta) => handleRepliesChange(comment.id, delta)}
              onTogglePin={canPin ? togglePin : undefined}
              focusPin={movedId === comment.id}
              focus={focus}
            />
          ))}
        </div>
      )}

      {thread.status === 'success' && (
        <div className={styles.list} tabIndex={-1} aria-label="Danh sách bình luận" {...{ [FOCUS_FALLBACK_ATTR]: '' }}>
          {thread.comments.length === 0 && thread.pinned.length === 0 && (
            <p className={styles.muted}>Chưa có bình luận nào. Hãy là người đầu tiên bình luận!</p>
          )}
          {thread.comments.map((comment) => (
            <CommentItem
              key={comment.id}
              comment={comment}
              currentUser={currentUser}
              onUpdate={thread.update}
              onDelete={handleDelete}
              onRepliesChange={(delta) => handleRepliesChange(comment.id, delta)}
              onTogglePin={canPin && !pinFull ? togglePin : undefined}
              focusPin={movedId === comment.id}
              focus={focus}
            />
          ))}
          {thread.hasMore && (
            <button
              type="button"
              className={styles.repliesToggle}
              onClick={() => void thread.loadMore()}
              disabled={thread.isLoadingMore}
            >
              {thread.isLoadingMore ? 'Đang tải…' : 'Xem thêm bình luận'}
            </button>
          )}
          {thread.loadMoreError && (
            <p className={styles.error} role="alert">
              {thread.loadMoreError}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
