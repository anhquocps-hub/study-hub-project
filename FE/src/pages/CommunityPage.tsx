import { useEffect, useState, type KeyboardEvent } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { ChatWorkspace, useChatRoom } from '../features/chat';
import {
  canPreview,
  CommunityAvatar,
  communityMeta,
  CommunityGate,
  JoinBar,
  MembershipButton,
  useCommunity,
  type Community,
} from '../features/communities';
import { ErrorState, Skeleton } from '../shared/ui';
import styles from './ChatRoomPage.module.css';
import tabStyles from './CommunityPage.module.css';
import { CommunityPosts } from './CommunityPosts';

function Loading() {
  return (
    <div className={styles.loading} role="status" aria-label="Đang tải cộng đồng">
      <Skeleton height="56px" />
      <Skeleton height="200px" />
    </div>
  );
}

/** Phòng chat của cộng đồng; người chưa tham gia xem trước được (Public / cùng trường) nhưng chưa nhắn được. */
function CommunityChat({ community, onChange }: { community: Community; onChange: (community: Community) => void }) {
  const { state, retry } = useChatRoom('COMMUNITY', community.id);
  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error')
    return (
      <div className={styles.loading}>
        <ErrorState title="Không tải được phòng chat" message={state.message} onRetry={retry} />
      </div>
    );
  const isMember = community.membership === 'MEMBER';
  return (
    <ChatWorkspace
      key={state.data.id}
      room={state.data}
      composer={isMember ? undefined : <JoinBar community={community} onChange={onChange} />}
      settingsMenu={isMember && <MembershipButton community={community} onChange={onChange} allowLeave />}
    />
  );
}

type Tab = 'posts' | 'chat';
const TABS: { id: Tab; label: string }[] = [
  { id: 'posts', label: 'Bài viết' },
  { id: 'chat', label: 'Chat' },
];
const tabKey = (communityId: string) => `unispace-community-tab:${communityId}`;

/** ?tab= trên URL > tab mở lần trước ở cộng đồng này > mặc định: môn học/trường đọc bài trước, sở thích vào chat. */
function initialTab(community: Community, fromUrl: string | null): Tab {
  if (fromUrl === 'posts' || fromUrl === 'chat') return fromUrl;
  try {
    const saved = localStorage.getItem(tabKey(community.id));
    if (saved === 'posts' || saved === 'chat') return saved;
  } catch {
    // localStorage bị chặn: dùng mặc định
  }
  return community.type === 'INTEREST' ? 'chat' : 'posts';
}

/** Cộng đồng xem trước được: tab "Bài viết" | "Chat" (ARIA tabs, phím mũi tên đổi tab). */
function CommunityTabs({ community, onChange }: { community: Community; onChange: (community: Community) => void }) {
  const [params, setParams] = useSearchParams();
  const tab = initialTab(community, params.get('tab'));

  useEffect(() => {
    try {
      localStorage.setItem(tabKey(community.id), tab);
    } catch {
      // bỏ qua
    }
  }, [community.id, tab]);

  const select = (next: Tab) => {
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        out.set('tab', next);
        return out;
      },
      { replace: true },
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const next: Tab = tab === 'posts' ? 'chat' : 'posts';
    select(next);
    document.getElementById(`community-tab-${next}`)?.focus();
  };

  return (
    <div className={tabStyles.shell}>
      <div className={tabStyles.bar}>
        <div className={tabStyles.identity}>
          <CommunityAvatar community={community} />
          <div className={tabStyles.identityText}>
            {/* Tab Chat có tiêu đề kênh riêng; tab Bài viết lấy tên cộng đồng làm tiêu đề trang. */}
            {tab === 'posts' ? (
              <h1 className={tabStyles.name}>{community.name}</h1>
            ) : (
              <p className={tabStyles.name}>{community.name}</p>
            )}
            <p className={tabStyles.meta}>
              {communityMeta(community)} · {community.memberCount.toLocaleString('vi-VN')} thành viên
            </p>
          </div>
        </div>
        <div className={tabStyles.tabs} role="tablist" aria-label={`Nội dung ${community.name}`}>
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`community-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              aria-controls="community-tabpanel"
              tabIndex={tab === t.id ? 0 : -1}
              className={tab === t.id ? `${tabStyles.tab} ${tabStyles.tabActive}` : tabStyles.tab}
              onClick={() => select(t.id)}
              onKeyDown={onKeyDown}
            >
              {t.label}
              {t.id === 'posts' && community.postCount > 0 && (
                <span className={tabStyles.count}>{community.postCount.toLocaleString('vi-VN')}</span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div
        id="community-tabpanel"
        role="tabpanel"
        aria-labelledby={`community-tab-${tab}`}
        className={tab === 'chat' ? tabStyles.chatPanel : tabStyles.postsPanel}
      >
        {tab === 'chat' ? (
          <CommunityChat community={community} onChange={onChange} />
        ) : (
          <CommunityPosts community={community} onChange={onChange} />
        )}
      </div>
    </div>
  );
}

/** /communities/:roomId — quyết định hiện màn khóa hay nội dung (bài viết / chat) theo quyền xem (PRD mục 11). */
export function CommunityPage() {
  const { roomId = '' } = useParams();
  const { state, retry } = useCommunity(roomId);
  const [updated, setUpdated] = useState<Community | null>(null);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error')
    return (
      <div className={styles.loading}>
        <ErrorState
          title={state.httpStatus === 404 ? 'Không tìm thấy cộng đồng' : 'Không tải được cộng đồng'}
          message={state.message}
          onRetry={state.httpStatus === 404 ? undefined : retry}
        />
      </div>
    );

  const community = updated?.id === roomId ? updated : state.data;
  return canPreview(community) ? (
    <CommunityTabs community={community} onChange={setUpdated} />
  ) : (
    <CommunityGate community={community} onChange={setUpdated} />
  );
}
