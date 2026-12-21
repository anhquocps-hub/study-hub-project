import { useState } from 'react';
import { Link } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import { notifyRoomsChanged } from '../../../shared/lib/rooms-events';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { Avatar, Button, ButtonLink, ConfirmDialog, ErrorState, Modal, Skeleton } from '../../../shared/ui';
import { membershipApi } from '../api';
import { JOIN_REQUEST_STATUS_LABELS, type JoinRequest } from '../model/membership-schemas';
import { shortUniversityName } from '../model/post-schemas';
import type { Recruitment } from '../model/recruitment-schemas';
import { timeAgo } from '../utils/time-ago';
import styles from './Membership.module.css';

interface Props {
  postId: string;
  recruitment: Recruitment;
  onChange: (recruitment: Recruitment) => void;
  onClose: () => void;
}

type Tab = 'pending' | 'done';

/** Chủ bài xem và duyệt yêu cầu tham gia (spec F07 mục 9). */
export function JoinRequestsModal({ postId, recruitment, onChange, onClose }: Props) {
  const { state, retry } = useAsyncData(`join-requests:${postId}`, (signal) =>
    membershipApi.listJoinRequests(postId, { limit: 50 }, signal),
  );
  const [tab, setTab] = useState<Tab>('pending');
  const [changed, setChanged] = useState<Record<string, JoinRequest>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; spaceId: string } | null>(null);
  const [confirm, setConfirm] = useState<{ request: JoinRequest; busy: boolean; error: string | null } | null>(null);

  const items = state.status === 'success' ? state.data.items.map((item) => changed[item.id] ?? item) : [];
  const pending = items.filter((item) => item.status === 'PENDING');
  const done = items.filter((item) => item.status !== 'PENDING' && item.status !== 'CANCELLED');
  const shown = tab === 'pending' ? pending : done;
  const canAccept = recruitment.status === 'RECRUITING';

  const accept = async (request: JoinRequest) => {
    setBusyId(request.id);
    setError(null);
    try {
      const result = await membershipApi.acceptJoinRequest(request.id);
      notifyRoomsChanged(); // nhóm mới hiện ngay ở thanh bên trái
      setChanged((map) => ({ ...map, [request.id]: result.joinRequest ?? { ...request, status: 'ACCEPTED' } }));
      onChange(result.recruitment);
      setNotice({
        text: result.spaceCreated
          ? `Đã nhận ${request.user.fullName} và tạo nhóm chat có kênh #general.`
          : `Đã thêm ${request.user.fullName} vào nhóm.`,
        spaceId: result.spaceId,
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const reject = async () => {
    if (!confirm) return;
    setConfirm({ ...confirm, busy: true, error: null });
    try {
      const updated = await membershipApi.rejectJoinRequest(confirm.request.id);
      setChanged((map) => ({ ...map, [updated.id]: updated }));
      onChange({ ...recruitment, pendingRequestCount: Math.max(0, (recruitment.pendingRequestCount ?? 1) - 1) });
      setConfirm(null);
    } catch (err) {
      setConfirm({ ...confirm, busy: false, error: getErrorMessage(err) });
    }
  };

  return (
    <Modal title="Yêu cầu tham gia" onClose={onClose} isBusy={busyId !== null}>
      <div className={styles.tabs} role="tablist" aria-label="Lọc yêu cầu">
        {(['pending', 'done'] as const).map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={tab === key ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setTab(key)}
          >
            {key === 'pending' ? `Đang chờ (${pending.length})` : `Đã xử lý (${done.length})`}
          </button>
        ))}
      </div>

      {!canAccept && tab === 'pending' && pending.length > 0 && (
        <p className={styles.note}>Bài đang {recruitment.status === 'FULL' ? 'đủ người' : 'ngừng tuyển'}: chưa nhận thêm được.</p>
      )}
      {notice && (
        <p className={styles.success} role="status">
          {notice.text}{' '}
          <Link to={`/spaces/${notice.spaceId}`} className={styles.link}>
            Vào nhóm
          </Link>
        </p>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      {state.status === 'loading' && (
        <div className={styles.list}>
          <Skeleton height="72px" />
          <Skeleton height="72px" />
        </div>
      )}
      {state.status === 'error' && <ErrorState title="Không tải được danh sách" message={state.message} onRetry={retry} />}
      {state.status === 'success' && shown.length === 0 && (
        <p className={styles.empty}>{tab === 'pending' ? 'Chưa có yêu cầu nào đang chờ.' : 'Chưa xử lý yêu cầu nào.'}</p>
      )}
      {shown.length > 0 && (
        <ul className={styles.list} aria-label={tab === 'pending' ? 'Yêu cầu đang chờ' : 'Yêu cầu đã xử lý'}>
          {shown.map((request) => (
            <li key={request.id} className={styles.item}>
              <Avatar name={request.user.fullName} src={request.user.avatarUrl} className={styles.avatar} />
              <div className={styles.itemBody}>
                <p className={styles.itemHead}>
                  <Link to={`/users/${request.user.id}`} className={styles.name}>
                    {request.user.fullName}
                  </Link>
                  {request.user.universityName && (
                    <span className={styles.muted}>{shortUniversityName(request.user.universityName)}</span>
                  )}
                  <span className={styles.muted}>• {timeAgo(request.createdAt)}</span>
                </p>
                {request.user.skills.length > 0 && (
                  <ul className={styles.skills} aria-label="Kỹ năng">
                    {request.user.skills.map((skill) => (
                      <li key={skill}>{skill}</li>
                    ))}
                  </ul>
                )}
                {request.message && <p className={styles.message}>“{request.message}”</p>}
              </div>
              <div className={styles.itemActions}>
                {request.status === 'PENDING' ? (
                  <>
                    <Button
                      onClick={() => void accept(request)}
                      isLoading={busyId === request.id}
                      disabled={!canAccept || (busyId !== null && busyId !== request.id)}
                      aria-label={`Chấp nhận ${request.user.fullName}`}
                    >
                      Chấp nhận
                    </Button>
                    <Button
                      variant="ghost"
                      onClick={() => setConfirm({ request, busy: false, error: null })}
                      disabled={busyId !== null}
                      aria-label={`Từ chối ${request.user.fullName}`}
                    >
                      Từ chối
                    </Button>
                  </>
                ) : (
                  <span className={request.status === 'ACCEPTED' ? styles.badgeOk : styles.badgeMuted}>
                    {JOIN_REQUEST_STATUS_LABELS[request.status]}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {recruitment.spaceId && !notice && (
        <ButtonLink to={`/spaces/${recruitment.spaceId}`} variant="secondary" className={styles.footerLink}>
          Vào nhóm
        </ButtonLink>
      )}

      {confirm && (
        <ConfirmDialog
          title={`Từ chối ${confirm.request.user.fullName}?`}
          message="Người này sẽ không gửi lại yêu cầu cho bài này được nữa. Bạn vẫn có thể mời họ sau."
          confirmLabel="Từ chối"
          isBusy={confirm.busy}
          error={confirm.error}
          onConfirm={() => void reject()}
          onCancel={() => setConfirm(null)}
        />
      )}
    </Modal>
  );
}
