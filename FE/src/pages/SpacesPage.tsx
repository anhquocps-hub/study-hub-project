import { useState } from 'react';
import { Crown, Users } from 'lucide-react';
import { Link, useSearchParams } from 'react-router';
import { CreateSpaceDialog, spaceApi, type SpaceCard } from '../features/chat';
import { timeAgo } from '../features/posts';
import { useAsyncData } from '../shared/hooks/use-async-data';
import { Badge, Button, EmptyState, ErrorState, IconPlus, Skeleton } from '../shared/ui';
import styles from './SpacesPage.module.css';

type Status = 'active' | 'closed';

const ROLE_TEXT = { OWNER: 'Trưởng nhóm', MODERATOR: 'Điều hành', MEMBER: null } as const;

function SpaceCardItem({ space }: { space: SpaceCard }) {
  const role = ROLE_TEXT[space.viewerRole];
  return (
    <li>
      <Link to={`/spaces/${space.id}`} className={styles.card}>
        <div className={styles.cardHead}>
          <h2 className={styles.cardTitle}>{space.name}</h2>
          <Badge variant={space.origin === 'RECRUITMENT' ? 'info' : 'neutral'}>
            {space.origin === 'RECRUITMENT' ? 'Từ bài tuyển' : 'Tự tạo'}
          </Badge>
        </div>
        {space.description && <p className={styles.description}>{space.description}</p>}
        <p className={styles.last}>
          {space.lastMessage ? (
            <>
              <span className={styles.lastAuthor}>{space.lastMessage.authorName}:</span> {space.lastMessage.excerpt || 'Tin nhắn'}
              <span className={styles.lastTime}> · {timeAgo(space.lastMessage.createdAt)}</span>
            </>
          ) : (
            <span className={styles.lastEmpty}>Chưa có tin nhắn nào</span>
          )}
        </p>
        <div className={styles.cardFoot}>
          <span className={styles.stat}>
            <Users size={14} aria-hidden="true" />
            {space.memberCount} thành viên
          </span>
          {space.status === 'ACTIVE' && (
            <span className={styles.stat}>
              <span className={space.onlineCount > 0 ? styles.dotOn : styles.dotOff} aria-hidden="true" />
              {space.onlineCount} đang trực tuyến
            </span>
          )}
          {role && (
            <span className={styles.stat}>
              {space.viewerRole === 'OWNER' && <Crown size={14} aria-hidden="true" className={styles.crown} />}
              {role}
            </span>
          )}
          {space.status === 'CLOSED' && space.closedAt && <span className={styles.stat}>Đóng {timeAgo(space.closedAt)}</span>}
        </div>
      </Link>
    </li>
  );
}

/** /spaces: mọi không gian nhóm của người dùng, tab Đang hoạt động / Đã đóng, hoạt động gần nhất trước. */
export function SpacesPage() {
  const [params, setParams] = useSearchParams();
  const status: Status = params.get('tab') === 'closed' ? 'closed' : 'active';
  const [creating, setCreating] = useState(false);
  const { state, retry } = useAsyncData(`space-overview:${status}`, (signal) => spaceApi.listSpaceOverview(status, signal));

  const setTab = (next: Status) => setParams(next === 'closed' ? { tab: 'closed' } : {}, { replace: true });
  const count = state.status === 'success' ? state.data.length : null;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Không gian nhóm</h1>
          <p className={styles.subtitle}>Nhóm học, nhóm đồ án của bạn: nhóm sinh từ bài tuyển và nhóm bạn tự tạo.</p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <IconPlus size={16} />
          Tạo không gian nhóm
        </Button>
      </header>
      {creating && <CreateSpaceDialog onClose={() => setCreating(false)} />}

      <div className={styles.tabs} role="tablist" aria-label="Trạng thái nhóm">
        {(['active', 'closed'] as const).map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={status === value}
            className={status === value ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setTab(value)}
          >
            {value === 'active' ? 'Đang hoạt động' : 'Đã đóng'}
            {status === value && count !== null && <span className={styles.count}>{count}</span>}
          </button>
        ))}
      </div>

      {state.status === 'loading' && (
        <div className={styles.grid} role="status" aria-label="Đang tải không gian nhóm">
          {[0, 1, 2].map((key) => (
            <Skeleton key={key} height="168px" />
          ))}
        </div>
      )}
      {state.status === 'error' && <ErrorState title="Không tải được không gian nhóm" message={state.message} onRetry={retry} />}
      {state.status === 'success' && state.data.length === 0 && (
        status === 'active' ? (
          <EmptyState
            title="Bạn chưa ở nhóm nào"
            message="Tạo một nhóm rồi mời bạn bè, hoặc xin vào nhóm qua bài tìm người trên bảng tin."
            action={
              <Button onClick={() => setCreating(true)}>
                <IconPlus size={16} />
                Tạo không gian nhóm
              </Button>
            }
          />
        ) : (
          <EmptyState title="Chưa có nhóm nào đã đóng" message="Nhóm do trưởng nhóm đóng sẽ hiện ở đây để bạn xem lại tin nhắn cũ." />
        )
      )}
      {state.status === 'success' && state.data.length > 0 && (
        <ul className={styles.grid} aria-label={status === 'active' ? 'Nhóm đang hoạt động' : 'Nhóm đã đóng'}>
          {state.data.map((space) => (
            <SpaceCardItem key={space.id} space={space} />
          ))}
        </ul>
      )}
    </div>
  );
}
