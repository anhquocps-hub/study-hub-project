import { useState } from 'react';
import { getErrorMessage } from '../../../services/http-client';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { Button, Modal, Skeleton } from '../../../shared/ui';
import { membershipApi, postsApi } from '../api';
import { JOIN_MESSAGE_MAX } from '../model/membership-schemas';
import type { Post } from '../model/post-schemas';
import styles from './Membership.module.css';

/** Bài tuyển đang mở của chính mình: nơi có thể mời người khác vào. */
export function useMyRecruitingPosts(userId: string | null) {
  const { state } = useAsyncData(`my-recruiting:${userId ?? ''}`, (signal) =>
    userId ? postsApi.listPosts({ authorId: userId, limit: 50 }, signal) : Promise.resolve({ items: [], nextCursor: null }),
  );
  const posts =
    state.status === 'success'
      ? state.data.items.filter((post) => post.recruitment?.viewer.isOwner && post.recruitment.status === 'RECRUITING')
      : [];
  return { posts, isLoading: state.status === 'loading' };
}

const titleOf = (post: Post) =>
  post.recruitment?.project?.projectName ?? post.recruitment?.studyGroup?.subjectName ?? post.content.slice(0, 40);

interface InviteDialogProps {
  invitee: { id: string; fullName: string };
  posts: Post[];
  onClose: () => void;
  /** Gửi xong, hộp thoại vẫn mở để hiện lời báo thành công. */
  onSent?: () => void;
}

/** "Mời vào nhóm": chọn bài tuyển đang mở của mình, lời nhắn tùy chọn (US-F07-04). */
export function InviteDialog({ invitee, posts, onClose, onSent }: InviteDialogProps) {
  const [postId, setPostId] = useState(posts[0]?.id ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await membershipApi.createInvitation(postId, invitee.id, message);
      setSent(true);
      onSent?.();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={`Mời ${invitee.fullName} vào nhóm`} onClose={onClose} isBusy={busy} size="sm">
      {sent ? (
        <>
          <p className={styles.success} role="status">
            Đã gửi lời mời. {invitee.fullName} sẽ thấy lời mời trong mục "Lời mời &amp; yêu cầu".
          </p>
          <div className={styles.dialogActions}>
            <Button onClick={onClose}>Xong</Button>
          </div>
        </>
      ) : (
        <>
          {posts.length > 1 ? (
            <label className={styles.field}>
              <span className={styles.label}>Mời vào bài tuyển</span>
              <select className={styles.select} value={postId} onChange={(event) => setPostId(event.target.value)}>
                {posts.map((post) => (
                  <option key={post.id} value={post.id}>
                    {titleOf(post)}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className={styles.note}>
              Bài tuyển: <strong>{posts[0] ? titleOf(posts[0]) : '—'}</strong>
            </p>
          )}
          <label className={styles.field}>
            <span className={styles.label}>
              Lời nhắn <span className={styles.muted}>(tùy chọn)</span>
            </span>
            <textarea
              className={styles.textarea}
              value={message}
              maxLength={JOIN_MESSAGE_MAX}
              rows={3}
              placeholder="vd: Nhóm mình đang cần thêm Backend, bạn tham gia nhé!"
              onChange={(event) => setMessage(event.target.value)}
            />
            <span className={styles.counter}>
              {message.length}/{JOIN_MESSAGE_MAX}
            </span>
          </label>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.dialogActions}>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Hủy
            </Button>
            <Button onClick={() => void send()} isLoading={busy} disabled={!postId}>
              Gửi lời mời
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}

/** Nút "Mời vào nhóm": chỉ hiện khi người xem có ít nhất một bài tuyển đang mở (spec F07 mục 9). */
export function InviteButton({ invitee, viewerId, className }: { invitee: { id: string; fullName: string }; viewerId: string | null; className?: string }) {
  const { posts, isLoading } = useMyRecruitingPosts(viewerId && viewerId !== invitee.id ? viewerId : null);
  const [open, setOpen] = useState(false);
  if (isLoading && viewerId) return <Skeleton width="120px" height="36px" />;
  if (!posts.length) return null;
  return (
    <>
      <Button variant="secondary" className={className} onClick={() => setOpen(true)}>
        Mời vào nhóm
      </Button>
      {open && <InviteDialog invitee={invitee} posts={posts} onClose={() => setOpen(false)} />}
    </>
  );
}
