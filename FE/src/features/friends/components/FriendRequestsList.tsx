import { useState } from 'react';
import { Link } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import { Avatar, Button, ErrorState, Skeleton, toast } from '../../../shared/ui';
import { timeAgo } from '../../posts';
import * as friendsApi from '../api/friends-api';
import { notifyFriendsChanged, useFriendRequests } from '../hooks/useFriends';
import type { FriendRequest } from '../model/friend-schemas';
import styles from './Friends.module.css';

/** Tab "Kết bạn" ở trang Lời mời & yêu cầu: lời mời nhận được (chấp nhận / từ chối) và lời mời đã gửi (hủy). */
export function FriendRequestsList() {
  const { state, retry } = useFriendRequests();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());

  if (state.status === 'loading')
    return (
      <div className={styles.list} role="status" aria-label="Đang tải lời mời kết bạn">
        <Skeleton height="64px" />
        <Skeleton height="64px" />
      </div>
    );
  if (state.status === 'error') return <ErrorState title="Không tải được lời mời kết bạn" message={state.message} onRetry={retry} />;

  const incoming = state.data.incoming.filter((item) => !done.has(item.id));
  const outgoing = state.data.outgoing.filter((item) => !done.has(item.id));

  const act = async (request: FriendRequest, kind: 'accept' | 'decline' | 'cancel') => {
    setBusyId(request.id);
    try {
      if (kind === 'accept') await friendsApi.acceptFriendRequest(request.id);
      else await friendsApi.removeFriendRequest(request.id);
      setDone((set) => new Set(set).add(request.id));
      notifyFriendsChanged();
      toast.success(
        kind === 'accept'
          ? `Bạn và ${request.user.fullName} đã là bạn bè.`
          : kind === 'decline'
            ? 'Đã từ chối lời mời.'
            : 'Đã hủy lời mời kết bạn.',
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
    setBusyId(null);
  };

  const row = (request: FriendRequest, actions: React.ReactNode) => (
    <li key={request.id} className={styles.item}>
      <Avatar name={request.user.fullName} src={request.user.avatarUrl} />
      <div className={styles.itemBody}>
        <Link to={`/users/${request.user.id}`} className={styles.name}>
          {request.user.fullName}
        </Link>
        <p className={styles.meta}>
          {[request.user.universityName, timeAgo(request.createdAt)].filter(Boolean).join(' • ')}
        </p>
      </div>
      <div className={styles.itemActions}>{actions}</div>
    </li>
  );

  return (
    <div className={styles.sections}>
      <section aria-labelledby="friend-incoming">
        <h2 id="friend-incoming" className={styles.sectionTitle}>
          Lời mời nhận được {incoming.length > 0 && <span className={styles.count}>{incoming.length}</span>}
        </h2>
        {incoming.length === 0 ? (
          <p className={styles.empty}>Chưa có lời mời kết bạn nào.</p>
        ) : (
          <ul className={styles.list}>
            {incoming.map((request) =>
              row(
                request,
                <>
                  <Button
                    isLoading={busyId === request.id}
                    disabled={busyId !== null && busyId !== request.id}
                    onClick={() => void act(request, 'accept')}
                    aria-label={`Chấp nhận kết bạn với ${request.user.fullName}`}
                  >
                    Chấp nhận
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busyId !== null}
                    onClick={() => void act(request, 'decline')}
                    aria-label={`Từ chối kết bạn với ${request.user.fullName}`}
                  >
                    Từ chối
                  </Button>
                </>,
              ),
            )}
          </ul>
        )}
      </section>

      <section aria-labelledby="friend-outgoing">
        <h2 id="friend-outgoing" className={styles.sectionTitle}>
          Lời mời đã gửi
        </h2>
        {outgoing.length === 0 ? (
          <p className={styles.empty}>Bạn chưa gửi lời mời kết bạn nào. Mở hồ sơ một người và bấm “Kết bạn”.</p>
        ) : (
          <ul className={styles.list}>
            {outgoing.map((request) =>
              row(
                request,
                <Button
                  variant="secondary"
                  isLoading={busyId === request.id}
                  disabled={busyId !== null && busyId !== request.id}
                  onClick={() => void act(request, 'cancel')}
                  aria-label={`Hủy lời mời kết bạn với ${request.user.fullName}`}
                >
                  Hủy lời mời
                </Button>,
              ),
            )}
          </ul>
        )}
      </section>
    </div>
  );
}
