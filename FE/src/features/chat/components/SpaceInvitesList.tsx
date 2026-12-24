import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { notifyRoomsChanged } from '../../../shared/lib/rooms-events';
import { Avatar, Button, ErrorState, Skeleton } from '../../../shared/ui';
import { timeAgo } from '../../posts';
import { spaceApi } from '../api';
import type { SpaceInvite } from '../model/space-schemas';
import styles from './SpaceInvitesList.module.css';

/** Lời mời vào không gian nhóm đang chờ (trang "Lời mời & yêu cầu"). Không có lời mời thì không hiện gì. */
export function SpaceInvitesList() {
  const navigate = useNavigate();
  const { state, retry } = useAsyncData('my-space-invites', (signal) => spaceApi.listMySpaceInvites(signal));
  const [gone, setGone] = useState<Set<string>>(new Set());
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (state.status === 'loading') return <Skeleton height="72px" />;
  if (state.status === 'error') return <ErrorState title="Không tải được lời mời vào nhóm" message={state.message} onRetry={retry} />;
  const items = state.data.filter((item) => !gone.has(item.id));
  if (items.length === 0) return null;

  const act = async (invite: SpaceInvite, kind: 'accept' | 'decline') => {
    setBusyId(invite.id);
    setError(null);
    try {
      if (kind === 'accept') {
        const { spaceId } = await spaceApi.acceptSpaceInvite(invite.id);
        notifyRoomsChanged();
        navigate(`/spaces/${spaceId}`);
        return;
      }
      await spaceApi.declineSpaceInvite(invite.id);
      setGone((current) => new Set(current).add(invite.id));
    } catch (err) {
      setError(getErrorMessage(err));
    }
    setBusyId(null);
  };

  return (
    <section className={styles.section} aria-labelledby="space-invites-title">
      <h2 id="space-invites-title" className={styles.title}>
        Lời mời vào không gian nhóm <span className={styles.count}>{items.length}</span>
      </h2>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      <ul className={styles.list}>
        {items.map((invite) => (
          <li key={invite.id} className={styles.item}>
            <Avatar name={invite.inviter.fullName} src={invite.inviter.avatarUrl} decorative />
            <div className={styles.body}>
              <p className={styles.head}>
                <Link to={`/users/${invite.inviter.id}`} className={styles.name}>
                  {invite.inviter.fullName}
                </Link>{' '}
                mời bạn vào <strong className={styles.group}>{invite.space.name}</strong>
              </p>
              <p className={styles.meta}>
                {invite.space.memberCount} thành viên · {timeAgo(invite.createdAt)}
              </p>
            </div>
            <div className={styles.actions}>
              <Button
                isLoading={busyId === invite.id}
                disabled={busyId !== null && busyId !== invite.id}
                onClick={() => void act(invite, 'accept')}
                aria-label={`Vào nhóm ${invite.space.name}`}
              >
                Vào nhóm
              </Button>
              <Button
                variant="ghost"
                disabled={busyId !== null}
                onClick={() => void act(invite, 'decline')}
                aria-label={`Từ chối lời mời vào ${invite.space.name}`}
              >
                Từ chối
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
