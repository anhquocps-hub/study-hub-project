import { Flag, Pencil, Pin, PinOff, Reply, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import iconSend from '../../../assets/figma/chat-send.svg';
import { getErrorMessage } from '../../../services/http-client';
import { Avatar, ConfirmDialog, FOCUS_FALLBACK_ATTR, IconActionButton } from '../../../shared/ui';
import { ReportButton } from '../../reports';
import { useCommentThread } from '../hooks/useCommentThread';
import type { CommentFocus } from '../hooks/useFocusedComment';
import type { Comment } from '../model/comment-schemas';
import { formatFullDate, timeAgo } from '../utils/time-ago';
import { CommentComposer } from './CommentComposer';
import styles from './Comments.module.css';

export interface CommentViewer {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}

interface CommentItemProps {
  comment: Comment;
  currentUser: CommentViewer | null;
  onUpdate: (commentId: string, content: string) => Promise<void>;
  onDelete: (comment: Comment) => Promise<void>;
  /** Chỉ bình luận gốc: phản hồi được thêm/xóa (để cập nhật replyCount và commentCount của bài). */
  onRepliesChange?: (delta: number) => void;
  /** Có khi người xem là tác giả bài và được ghim / bỏ ghim bình luận này (chưa đủ 3 ghim hoặc đang ghim). */
  onTogglePin?: (comment: Comment) => Promise<void>;
  /** Vừa ghim / bỏ ghim: bình luận đổi chỗ nên đưa focus về nút ghim của nó. */
  focusPin?: boolean;
  /** Mở từ thông báo: bình luận này (hoặc phản hồi trong nó) cần được cuộn tới và tô sáng. */
  focus?: CommentFocus;
}

/** Thời gian tô sáng bình luận vừa mở từ thông báo. */
const HIGHLIGHT_MS = 2000;

type FocusTarget = 'edit' | 'reply' | null;

/** Một bình luận. Bình luận gốc có thêm nút "Trả lời" và luồng phản hồi (tải khi mở). */
export function CommentItem({ comment, currentUser, onUpdate, onDelete, onRepliesChange, onTogglePin, focusPin, focus }: CommentItemProps) {
  const isRoot = comment.parentId === null;
  const isMine = currentUser?.id === comment.author.id;
  const author = comment.author.fullName;
  const [isEditing, setIsEditing] = useState(false);
  const [isReplying, setIsReplying] = useState(false);
  const [isRepliesOpen, setIsRepliesOpen] = useState(false);
  const [confirmState, setConfirmState] = useState<{ busy: boolean; error: string | null } | null>(null);
  // Đóng ô sửa/trả lời thì trả focus về nút đã mở nó (nút bị ẩn khi đang sửa).
  const [focusTarget, setFocusTarget] = useState<FocusTarget>(null);
  const editBtnRef = useRef<HTMLButtonElement>(null);
  const replyBtnRef = useRef<HTMLButtonElement>(null);
  const pinBtnRef = useRef<HTMLButtonElement>(null);
  const [isPinning, setIsPinning] = useState(false);
  const isPinned = comment.pinnedAt !== null;
  const replies = useCommentThread(comment.postId, comment.id, isRoot && isRepliesOpen);
  const repliesId = `comment-${comment.id}-replies`;

  useEffect(() => {
    if (!focusTarget) return;
    (focusTarget === 'edit' ? editBtnRef : replyBtnRef).current?.focus();
    setFocusTarget(null);
  }, [focusTarget]);

  useEffect(() => {
    if (focusPin) pinBtnRef.current?.focus();
  }, [focusPin]);

  const articleRef = useRef<HTMLElement>(null);
  const [isHighlighted, setIsHighlighted] = useState(false);
  const isTarget = focus?.target.id === comment.id;
  const holdsTarget = isRoot && !isTarget && focus?.root.id === comment.id;

  useEffect(() => {
    if (focus && holdsTarget) setIsRepliesOpen(true);
  }, [focus, holdsTarget]);

  useEffect(() => {
    if (focus && holdsTarget && replies.status === 'success') void replies.reveal(focus.target);
  }, [focus, holdsTarget, replies.status]);

  useEffect(() => {
    if (!focus || !isTarget) return;
    articleRef.current?.scrollIntoView({ block: 'center' });
    articleRef.current?.focus({ preventScroll: true });
    setIsHighlighted(true);
    const timer = setTimeout(() => setIsHighlighted(false), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [focus, isTarget]);

  const togglePin = async () => {
    if (!onTogglePin || isPinning) return;
    setIsPinning(true);
    try {
      await onTogglePin(comment);
    } finally {
      setIsPinning(false);
    }
  };

  const closeEditor = () => {
    setIsEditing(false);
    setFocusTarget('edit');
  };

  const closeReply = () => {
    setIsReplying(false);
    setFocusTarget('reply');
  };

  const handleDelete = async () => {
    setConfirmState({ busy: true, error: null });
    try {
      await onDelete(comment); // thành công: bình luận bị gỡ, focus chuyển về vùng danh sách
      setConfirmState(null); // gốc còn phản hồi thì vẫn hiện dạng "đã xóa": phải tự đóng hộp xác nhận
    } catch (error) {
      setConfirmState({ busy: false, error: getErrorMessage(error) });
    }
  };

  const handleReply = async (content: string) => {
    await replies.create(content);
    onRepliesChange?.(1);
    closeReply();
  };

  const handleDeleteReply = async (reply: Comment) => {
    await replies.remove(reply.id);
    onRepliesChange?.(-1);
  };

  const startReply = () => {
    setIsReplying(true);
    setIsRepliesOpen(true);
  };

  const hiddenReplies = comment.replyCount - replies.comments.length;

  return (
    <article
      ref={articleRef}
      className={isRoot ? styles.comment : `${styles.comment} ${styles.reply}`}
      aria-label={`Bình luận của ${author}`}
      tabIndex={isTarget ? -1 : undefined}
      data-highlighted={isHighlighted || undefined}
    >
      <Link to={`/users/${comment.author.id}`} className={styles.avatarLink} tabIndex={-1} aria-hidden="true">
        <Avatar name={author} src={comment.author.avatarUrl} className={isRoot ? styles.avatar : styles.avatarSm} />
      </Link>
      <div className={styles.commentMain}>
        {isEditing ? (
          <CommentComposer
            label="Sửa bình luận"
            submitLabel="Lưu"
            initialValue={comment.content}
            autoFocus
            onSubmit={async (content) => {
              await onUpdate(comment.id, content);
              closeEditor();
            }}
            onCancel={closeEditor}
          />
        ) : (
          <div className={comment.isDeleted ? `${styles.bubble} ${styles.deleted}` : styles.bubble}>
            {comment.isDeleted ? (
              <p className={styles.commentContent}>Bình luận đã bị xóa</p>
            ) : (
              <>
                <Link to={`/users/${comment.author.id}`} className={styles.commentAuthor}>
                  {author}
                </Link>
                <p className={styles.commentContent}>{comment.content}</p>
              </>
            )}
          </div>
        )}

        {!isEditing && (
          <div className={styles.commentMeta}>
            <time dateTime={comment.createdAt} title={formatFullDate(comment.createdAt)}>
              {timeAgo(comment.createdAt)}
            </time>
            {comment.isEdited && !comment.isDeleted && <span>(đã sửa)</span>}
            {onTogglePin && isRoot && !comment.isDeleted && (
              <IconActionButton
                ref={pinBtnRef}
                label={isPinned ? 'Bỏ ghim' : 'Ghim'}
                accessibleName={`${isPinned ? 'Bỏ ghim' : 'Ghim'} bình luận của ${author}`}
                className={styles.iconBtn}
                data-active={isPinned || undefined}
                onClick={() => void togglePin()}
                disabled={isPinning}
              >
                {isPinned ? <PinOff size={14} aria-hidden="true" /> : <Pin size={14} aria-hidden="true" />}
              </IconActionButton>
            )}
            {isRoot && currentUser && !comment.isDeleted && (
              <IconActionButton ref={replyBtnRef} label="Trả lời" className={styles.iconBtn} onClick={startReply}>
                <Reply size={14} aria-hidden="true" />
              </IconActionButton>
            )}
            {currentUser && !isMine && !comment.isDeleted && (
              <ReportButton
                target={{ type: 'COMMENT', id: comment.id, name: `của ${author}` }}
                className={styles.iconBtn}
                icon={<Flag size={14} aria-hidden="true" />}
              />
            )}
            {isMine && !comment.isDeleted && (
              <>
                <IconActionButton
                  ref={editBtnRef}
                  label="Sửa"
                  accessibleName={`Sửa bình luận của ${author}`}
                  className={styles.iconBtn}
                  onClick={() => setIsEditing(true)}
                >
                  <Pencil size={14} aria-hidden="true" />
                </IconActionButton>
                <IconActionButton
                  label="Xóa"
                  accessibleName={`Xóa bình luận của ${author}`}
                  className={`${styles.iconBtn} ${styles.danger}`}
                  onClick={() => setConfirmState({ busy: false, error: null })}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </IconActionButton>
              </>
            )}
          </div>
        )}

        {isRoot && (comment.replyCount > 0 || isRepliesOpen) && (
          <button
            type="button"
            className={styles.repliesToggle}
            aria-expanded={isRepliesOpen}
            aria-controls={isRepliesOpen ? repliesId : undefined}
            onClick={() => {
              setIsRepliesOpen((open) => !open);
              setIsReplying(false);
            }}
          >
            {isRepliesOpen ? 'Ẩn phản hồi' : `Xem ${comment.replyCount} phản hồi`}
          </button>
        )}

        {isRoot && isRepliesOpen && (
          <div id={repliesId} className={styles.replies} tabIndex={-1} {...{ [FOCUS_FALLBACK_ATTR]: '' }}>
            {replies.status === 'loading' && (
              <p className={styles.muted} role="status">
                Đang tải phản hồi…
              </p>
            )}
            {replies.status === 'error' && (
              <p className={styles.error} role="alert">
                {replies.error}{' '}
                <button type="button" className={styles.linkBtn} onClick={replies.retry}>
                  Thử lại
                </button>
              </p>
            )}
            {replies.comments.map((reply) => (
              <CommentItem
                key={reply.id}
                comment={reply}
                currentUser={currentUser}
                onUpdate={replies.update}
                onDelete={handleDeleteReply}
                focus={focus}
              />
            ))}
            {replies.status === 'success' && replies.hasMore && hiddenReplies > 0 && (
              <button
                type="button"
                className={styles.repliesToggle}
                onClick={() => void replies.loadMore()}
                disabled={replies.isLoadingMore}
              >
                {replies.isLoadingMore ? 'Đang tải…' : `Xem thêm ${hiddenReplies} phản hồi`}
              </button>
            )}
            {replies.loadMoreError && (
              <p className={styles.error} role="alert">
                {replies.loadMoreError}
              </p>
            )}
            {isReplying && currentUser && replies.status === 'success' && (
              <CommentComposer
                label={`Trả lời ${author}`}
                placeholder={`Trả lời ${author}…`}
                submitLabel="Gửi phản hồi"
                submitIcon={iconSend}
                viewer={currentUser}
                autoFocus
                onSubmit={handleReply}
                onCancel={closeReply}
              />
            )}
          </div>
        )}
      </div>

      {confirmState && (
        <ConfirmDialog
          title="Xóa bình luận?"
          message={
            isRoot && comment.replyCount > 0
              ? `Bình luận sẽ bị xóa. ${comment.replyCount} phản hồi bên dưới vẫn được giữ lại.`
              : 'Bình luận sẽ bị xóa vĩnh viễn.'
          }
          confirmLabel="Xóa bình luận"
          isBusy={confirmState.busy}
          error={confirmState.error}
          onConfirm={() => void handleDelete()}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </article>
  );
}
