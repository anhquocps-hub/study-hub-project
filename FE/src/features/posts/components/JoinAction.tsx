import { useState } from 'react';
import { useNavigate } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import { notifyRoomsChanged } from '../../../shared/lib/rooms-events';
import { Button, ButtonLink, Modal } from '../../../shared/ui';
import { membershipApi } from '../api';
import { JOIN_MESSAGE_MAX } from '../model/membership-schemas';
import type { Post } from '../model/post-schemas';
import type { Recruitment } from '../model/recruitment-schemas';
import { JoinRequestsModal } from './JoinRequestsModal';
import styles from './Membership.module.css';

/** id của mục "Đồng đội phù hợp" trên trang chi tiết bài tuyển (F16). */
export const SUGGESTED_MEMBERS_ID = 'dong-doi-phu-hop';

interface JoinActionProps {
  post: Post;
  recruitment: Recruitment;
  /** Cập nhật lại phần tuyển của bài sau khi xin vào / hủy / nhận người. */
  onChange: (recruitment: Recruitment) => void;
}

/** Nút trên thẻ bài tuyển, đổi theo quan hệ của người xem với bài (spec F07 mục 9). */
export function JoinAction({ post, recruitment: r, onChange }: JoinActionProps) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<'join' | 'requests' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { viewer } = r;
  const withViewer = (patch: Partial<Recruitment['viewer']>) => onChange({ ...r, viewer: { ...viewer, ...patch } });

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const spaceLink = r.spaceId && (
    <ButtonLink to={`/spaces/${r.spaceId}`} variant="secondary" className={styles.action}>
      Vào nhóm
    </ButtonLink>
  );

  let content: React.ReactNode = null;
  if (viewer.isOwner) {
    const count = r.pendingRequestCount ?? 0;
    content = (
      <>
        <Button variant={count > 0 ? 'primary' : 'secondary'} className={styles.action} onClick={() => setDialog('requests')}>
          Yêu cầu tham gia ({count})
        </Button>
        {r.status === 'RECRUITING' && (
          <ButtonLink to={`/posts/${post.id}#${SUGGESTED_MEMBERS_ID}`} variant="ghost" className={styles.action}>
            Xem đồng đội phù hợp
          </ButtonLink>
        )}
        {spaceLink}
      </>
    );
  } else if (viewer.isMember) {
    content = spaceLink;
  } else if (viewer.invitationStatus === 'PENDING' && viewer.invitationId) {
    const invitationId = viewer.invitationId;
    content = (
      <>
        <span className={styles.note}>Bạn được mời vào nhóm này</span>
        <Button
          className={styles.action}
          isLoading={busy}
          onClick={() =>
            run(async () => {
              const result = await membershipApi.acceptInvitation(invitationId);
              notifyRoomsChanged(); // nhóm mới hiện ngay ở thanh bên trái
              onChange(result.recruitment);
              navigate(`/spaces/${result.spaceId}`);
            })
          }
        >
          Chấp nhận lời mời
        </Button>
        <Button
          variant="ghost"
          className={styles.action}
          disabled={busy}
          onClick={() =>
            run(async () => {
              await membershipApi.declineInvitation(invitationId);
              withViewer({ invitationStatus: 'DECLINED' });
            })
          }
        >
          Từ chối
        </Button>
      </>
    );
  } else if (r.status !== 'RECRUITING') {
    content = null; // nhãn "Đã đủ người" / "Đã đóng" đã hiện ở đầu thẻ
  } else if (viewer.joinRequestStatus === 'PENDING') {
    content = (
      <>
        <span className={styles.pending}>Đang chờ duyệt</span>
        <Button
          variant="ghost"
          className={styles.action}
          isLoading={busy}
          onClick={() =>
            run(async () => {
              await membershipApi.cancelMyJoinRequest(post.id);
              withViewer({ joinRequestStatus: 'CANCELLED' });
            })
          }
        >
          Hủy yêu cầu
        </Button>
      </>
    );
  } else if (viewer.joinRequestStatus === 'REJECTED') {
    content = (
      <Button variant="secondary" className={styles.action} disabled>
        Đã bị từ chối
      </Button>
    );
  } else {
    content = (
      <Button className={styles.action} onClick={() => setDialog('join')}>
        Xin tham gia
      </Button>
    );
  }

  if (!content && !error) return null;
  return (
    <div className={styles.joinRow}>
      {content}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {dialog === 'join' && (
        <JoinRequestDialog
          postId={post.id}
          title={r.project?.projectName ?? r.studyGroup?.subjectName ?? 'nhóm'}
          onClose={() => setDialog(null)}
          onSent={() => {
            setDialog(null);
            withViewer({ joinRequestStatus: 'PENDING' });
          }}
        />
      )}
      {dialog === 'requests' && (
        <JoinRequestsModal postId={post.id} recruitment={r} onChange={onChange} onClose={() => setDialog(null)} />
      )}
    </div>
  );
}

/** Hộp "Xin tham gia": lời nhắn tùy chọn tối đa 500 ký tự, có bộ đếm. */
function JoinRequestDialog({ postId, title, onClose, onSent }: { postId: string; title: string; onClose: () => void; onSent: () => void }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await membershipApi.createJoinRequest(postId, message);
      onSent();
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={`Xin tham gia ${title}`} onClose={onClose} isBusy={busy} size="sm">
      <label className={styles.field}>
        <span className={styles.label}>
          Lời nhắn cho chủ nhóm <span className={styles.muted}>(tùy chọn)</span>
        </span>
        <textarea
          className={styles.textarea}
          value={message}
          maxLength={JOIN_MESSAGE_MAX}
          rows={4}
          placeholder="vd: Mình biết React 1 năm, rảnh tối T3–T5."
          onChange={(event) => setMessage(event.target.value)}
          autoFocus
        />
        <span className={styles.counter} aria-live="polite">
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
        <Button onClick={() => void send()} isLoading={busy}>
          Gửi yêu cầu
        </Button>
      </div>
    </Modal>
  );
}
