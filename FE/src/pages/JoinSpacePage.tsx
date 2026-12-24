import { useState } from 'react';
import { Users } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router';
import { spaceApi, type InviteLinkPreview } from '../features/chat';
import { getErrorMessage } from '../services/http-client';
import { useAsyncData } from '../shared/hooks/use-async-data';
import { notifyRoomsChanged } from '../shared/lib/rooms-events';
import { Button, ButtonLink, ErrorState, Skeleton } from '../shared/ui';
import styles from './JoinSpacePage.module.css';

const BLOCKED: Record<Exclude<InviteLinkPreview['status'], 'VALID'>, string> = {
  EXPIRED: 'Link mời này đã hết hạn. Nhờ người gửi tạo link mới.',
  REVOKED: 'Link mời này đã bị thu hồi. Nhờ người gửi tạo link mới.',
  USED_UP: 'Link mời này đã hết lượt dùng. Nhờ người gửi tạo link mới.',
  SPACE_CLOSED: 'Nhóm này đã đóng, không nhận thêm thành viên.',
};

/** /join/:code: xem trước nhóm từ link mời rồi bấm "Tham gia". Khách được đưa qua đăng nhập rồi quay lại đây. */
export function JoinSpacePage() {
  const { code = '' } = useParams();
  const navigate = useNavigate();
  const { state, retry } = useAsyncData(`invite-link:${code}`, (signal) => spaceApi.previewInviteLink(code, signal));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const { spaceId } = await spaceApi.joinByInviteLink(code);
      notifyRoomsChanged();
      navigate(`/spaces/${spaceId}`, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <main className={styles.page}>
      <section className={styles.card} aria-labelledby="join-title" aria-busy={state.status === 'loading'}>
        {state.status === 'loading' && (
          <div className={styles.loading} role="status" aria-label="Đang tải lời mời">
            <Skeleton height="28px" />
            <Skeleton height="18px" />
            <Skeleton height="44px" />
          </div>
        )}
        {state.status === 'error' && (
          <ErrorState
            title="Không mở được link mời"
            message={state.message || 'Link có thể đã sai. Kiểm tra lại đường dẫn bạn nhận được.'}
            onRetry={retry}
          />
        )}
        {state.status === 'success' && (
          <>
            <p className={styles.eyebrow}>Bạn được mời vào không gian nhóm</p>
            <h1 id="join-title" className={styles.title}>
              {state.data.space.name}
            </h1>
            <p className={styles.meta}>
              <Users size={16} aria-hidden="true" />
              {state.data.space.memberCount} thành viên
            </p>
            {state.data.space.description && <p className={styles.description}>{state.data.space.description}</p>}

            {state.data.membership === 'MEMBER' ? (
              <>
                <p className={styles.note}>Bạn đã ở trong nhóm này.</p>
                <ButtonLink to={`/spaces/${state.data.space.id}`}>Mở nhóm</ButtonLink>
              </>
            ) : state.data.membership === 'BANNED' ? (
              <p className={styles.blocked} role="alert">
                Bạn đã bị chặn khỏi nhóm này nên không tham gia được.
              </p>
            ) : state.data.status !== 'VALID' ? (
              <p className={styles.blocked} role="alert">
                {BLOCKED[state.data.status]}
              </p>
            ) : (
              <Button onClick={() => void join()} isLoading={busy} loadingText="Đang vào nhóm…" className={styles.join}>
                Tham gia nhóm
              </Button>
            )}
            {error && (
              <p className={styles.blocked} role="alert">
                {error}
              </p>
            )}
          </>
        )}
        <Link to="/spaces" className={styles.back}>
          Xem các nhóm của bạn
        </Link>
      </section>
    </main>
  );
}
