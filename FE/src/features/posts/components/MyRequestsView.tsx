import { useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import { notifyRoomsChanged } from '../../../shared/lib/rooms-events';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { Avatar, Button, ErrorState, Skeleton } from '../../../shared/ui';
import { membershipApi } from '../api';
import {
  INVITATION_STATUS_LABELS,
  JOIN_REQUEST_STATUS_LABELS,
  type Invitation,
  type JoinRequest,
} from '../model/membership-schemas';
import { timeAgo } from '../utils/time-ago';
import styles from './Membership.module.css';

type Tab = 'invitations' | 'requests' | 'extra';

interface MyRequestsViewProps {
  /** Tab thêm do trang ghép vào (vd. "Kết bạn" của feature friends), để posts không phụ thuộc feature khác. */
  extraTab?: { label: ReactNode; content: ReactNode };
  initialTab?: Tab;
  /** Hiện trên đầu tab "Lời mời nhận được" (vd. lời mời vào không gian nhóm của feature chat). */
  invitationsExtra?: ReactNode;
}

/** Trang "Lời mời & yêu cầu": lời mời nhận được và yêu cầu tham gia đã gửi (US-F07-05, US-F07-06). */
export function MyRequestsView({ extraTab, initialTab = 'invitations', invitationsExtra }: MyRequestsViewProps = {}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  return (
    <section className={styles.panel} aria-labelledby="my-requests-title">
      <h1 id="my-requests-title" className={styles.pageTitle}>
        Lời mời &amp; yêu cầu
      </h1>
      <div className={styles.tabs} role="tablist" aria-label="Loại">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'invitations'}
          className={tab === 'invitations' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
          onClick={() => setTab('invitations')}
        >
          Lời mời nhận được
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'requests'}
          className={tab === 'requests' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
          onClick={() => setTab('requests')}
        >
          Yêu cầu đã gửi
        </button>
        {extraTab && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'extra'}
            className={tab === 'extra' ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setTab('extra')}
          >
            {extraTab.label}
          </button>
        )}
      </div>
      {tab === 'invitations' ? (
        <>
          {invitationsExtra}
          <InvitationList />
        </>
      ) : tab === 'requests' ? <RequestList /> : extraTab?.content}
    </section>
  );
}

function ListSkeleton() {
  return (
    <div className={styles.list}>
      <Skeleton height="72px" />
      <Skeleton height="72px" />
    </div>
  );
}

function InvitationList() {
  const navigate = useNavigate();
  const { state, retry } = useAsyncData('my-invitations', (signal) => membershipApi.listMyInvitations({ limit: 50 }, signal));
  const [changed, setChanged] = useState<Record<string, Invitation>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status === 'loading') return <ListSkeleton />;
  if (state.status === 'error') return <ErrorState title="Không tải được lời mời" message={state.message} onRetry={retry} />;
  const items = state.data.items.map((item) => changed[item.id] ?? item).filter((item) => item.status !== 'CANCELLED');
  if (items.length === 0) return <p className={styles.empty}>Chưa có lời mời nào.</p>;

  const act = async (invitation: Invitation, kind: 'accept' | 'decline') => {
    setBusyId(invitation.id);
    setError(null);
    try {
      if (kind === 'accept') {
        const result = await membershipApi.acceptInvitation(invitation.id);
        notifyRoomsChanged(); // nhóm mới hiện ngay ở thanh bên trái
        navigate(`/spaces/${result.spaceId}`);
        return;
      }
      const updated = await membershipApi.declineInvitation(invitation.id);
      setChanged((map) => ({ ...map, [updated.id]: updated }));
    } catch (err) {
      setError(getErrorMessage(err));
    }
    setBusyId(null);
  };

  return (
    <>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <ul className={styles.list} aria-label="Lời mời nhận được">
        {items.map((invitation) => (
          <li key={invitation.id} className={styles.item}>
            <Avatar name={invitation.inviter.fullName} src={invitation.inviter.avatarUrl} className={styles.avatar} />
            <div className={styles.itemBody}>
              <p className={styles.itemHead}>
                <Link to={`/users/${invitation.inviter.id}`} className={styles.name}>
                  {invitation.inviter.fullName}
                </Link>
                <span className={styles.muted}>mời bạn vào</span>
                <Link to={`/posts/${invitation.postId}`} className={styles.name}>
                  {invitation.title}
                </Link>
                <span className={styles.muted}>• {timeAgo(invitation.createdAt)}</span>
              </p>
              {invitation.message && <p className={styles.message}>“{invitation.message}”</p>}
            </div>
            <div className={styles.itemActions}>
              {invitation.status === 'PENDING' ? (
                <>
                  <Button
                    isLoading={busyId === invitation.id}
                    disabled={busyId !== null && busyId !== invitation.id}
                    onClick={() => void act(invitation, 'accept')}
                    aria-label={`Chấp nhận lời mời vào ${invitation.title}`}
                  >
                    Chấp nhận
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busyId !== null}
                    onClick={() => void act(invitation, 'decline')}
                    aria-label={`Từ chối lời mời vào ${invitation.title}`}
                  >
                    Từ chối
                  </Button>
                </>
              ) : (
                <span className={invitation.status === 'ACCEPTED' ? styles.badgeOk : styles.badgeMuted}>
                  {INVITATION_STATUS_LABELS[invitation.status]}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function RequestList() {
  const { state, retry } = useAsyncData('my-join-requests', (signal) => membershipApi.listMyJoinRequests({ limit: 50 }, signal));
  const [changed, setChanged] = useState<Record<string, JoinRequest>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status === 'loading') return <ListSkeleton />;
  if (state.status === 'error') return <ErrorState title="Không tải được yêu cầu" message={state.message} onRetry={retry} />;
  const items = state.data.items.map((item) => changed[item.id] ?? item);
  if (items.length === 0) return <p className={styles.empty}>Bạn chưa gửi yêu cầu tham gia nào.</p>;

  const cancel = async (request: JoinRequest) => {
    setBusyId(request.id);
    setError(null);
    try {
      await membershipApi.cancelMyJoinRequest(request.postId);
      setChanged((map) => ({ ...map, [request.id]: { ...request, status: 'CANCELLED' } }));
    } catch (err) {
      setError(getErrorMessage(err));
    }
    setBusyId(null);
  };

  return (
    <>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <ul className={styles.list} aria-label="Yêu cầu đã gửi">
        {items.map((request) => (
          <li key={request.id} className={styles.item}>
            <div className={styles.itemBody}>
              <p className={styles.itemHead}>
                <span className={styles.muted}>Xin vào</span>
                <Link to={`/posts/${request.postId}`} className={styles.name}>
                  {request.title || 'bài tuyển'}
                </Link>
                <span className={styles.muted}>• {timeAgo(request.createdAt)}</span>
              </p>
              {request.message && <p className={styles.message}>“{request.message}”</p>}
            </div>
            <div className={styles.itemActions}>
              <span className={request.status === 'ACCEPTED' ? styles.badgeOk : styles.badgeMuted}>
                {JOIN_REQUEST_STATUS_LABELS[request.status]}
              </span>
              {request.status === 'PENDING' && (
                <Button variant="ghost" isLoading={busyId === request.id} onClick={() => void cancel(request)}>
                  Hủy yêu cầu
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
