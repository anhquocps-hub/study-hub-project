import { Settings } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { ChatWorkspace, useChatRoom, useGroupRoleChanged } from '../features/chat';
import {
  canPreview,
  communitiesApi,
  CommunityAvatar,
  communityMeta,
  CommunityGate,
  communityPermissions,
  CommunitySettingsDialog,
  JoinBar,
  MembershipButton,
  useCommunity,
  type Community,
} from '../features/communities';
import { ErrorState, IconActionButton, Skeleton } from '../shared/ui';
import styles from './ChatRoomPage.module.css';
import tabStyles from './CommunityPage.module.css';
import { CommunityMembers } from './CommunityMembers';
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
  const { state, retry, refresh } = useChatRoom('COMMUNITY', community.id);
  useGroupRoleChanged('COMMUNITY', community.id, refresh);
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

type Tab = 'posts' | 'chat' | 'members';
const TAB_LABELS: Record<Tab, string> = { posts: 'Bài viết', chat: 'Chat', members: 'Thành viên' };
const isTab = (value: string | null): value is Tab => value === 'posts' || value === 'chat' || value === 'members';

/** Tab "Thành viên" chỉ thành viên thấy (người xem trước chỉ có Bài viết / Chat). */
const tabsOf = (community: Community): Tab[] =>
  community.membership === 'MEMBER' ? ['posts', 'chat', 'members'] : ['posts', 'chat'];
const tabKey = (communityId: string) => `unispace-community-tab:${communityId}`;

/** ?tab= trên URL > tab mở lần trước ở cộng đồng này > mặc định: môn học/trường đọc bài trước, sở thích vào chat. */
function initialTab(community: Community, fromUrl: string | null): Tab {
  const allowed = tabsOf(community);
  if (isTab(fromUrl) && allowed.includes(fromUrl)) return fromUrl;
  try {
    const saved = localStorage.getItem(tabKey(community.id));
    if (isTab(saved) && allowed.includes(saved)) return saved;
  } catch {
    // localStorage bị chặn: dùng mặc định
  }
  return community.type === 'INTEREST' ? 'chat' : 'posts';
}

/** Cộng đồng xem trước được: tab "Bài viết" | "Chat" | "Thành viên" (ARIA tabs, phím mũi tên đổi tab). */
function CommunityTabs({ community, onChange }: { community: Community; onChange: (community: Community) => void }) {
  const [params, setParams] = useSearchParams();
  const tabs = tabsOf(community);
  const tab = initialTab(community, params.get('tab'));
  const [settingsOpen, setSettingsOpen] = useState(false);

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
    const index = tabs.indexOf(tab);
    const targets: Record<string, number> = {
      ArrowRight: (index + 1) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    };
    if (!(event.key in targets)) return;
    event.preventDefault();
    const next = tabs[targets[event.key]];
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
        <div className={tabStyles.barEnd}>
        <div className={tabStyles.tabs} role="tablist" aria-label={`Nội dung ${community.name}`}>
          {tabs.map((id) => (
            <button
              key={id}
              id={`community-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={tab === id}
              aria-controls="community-tabpanel"
              tabIndex={tab === id ? 0 : -1}
              className={tab === id ? `${tabStyles.tab} ${tabStyles.tabActive}` : tabStyles.tab}
              onClick={() => select(id)}
              onKeyDown={onKeyDown}
            >
              {TAB_LABELS[id]}
              {id === 'posts' && community.postCount > 0 && (
                <span className={tabStyles.count}>{community.postCount.toLocaleString('vi-VN')}</span>
              )}
              {id === 'members' && community.pendingCount > 0 && (
                <span className={`${tabStyles.count} ${tabStyles.countAlert}`}>
                  {community.pendingCount}
                  <span className={tabStyles.srOnly}> yêu cầu đang chờ duyệt</span>
                </span>
              )}
            </button>
          ))}
        </div>
        {communityPermissions.canEditSettings(community.myRole) && (
          <IconActionButton label="Cài đặt cộng đồng" className={tabStyles.settings} onClick={() => setSettingsOpen(true)}>
            <Settings size={18} aria-hidden="true" />
          </IconActionButton>
        )}
        </div>
      </div>
      {settingsOpen && (
        <CommunitySettingsDialog community={community} onSaved={onChange} onClose={() => setSettingsOpen(false)} />
      )}
      <div
        id="community-tabpanel"
        role="tabpanel"
        aria-labelledby={`community-tab-${tab}`}
        className={tab === 'chat' ? tabStyles.chatPanel : tabStyles.postsPanel}
      >
        {tab === 'chat' && <CommunityChat community={community} onChange={onChange} />}
        {tab === 'posts' && <CommunityPosts community={community} onChange={onChange} />}
        {tab === 'members' && <CommunityMembers community={community} onChange={onChange} />}
      </div>
    </div>
  );
}

/** /communities/:roomId — quyết định hiện màn khóa hay nội dung (bài viết / chat) theo quyền xem (PRD mục 11). */
export function CommunityPage() {
  const { roomId = '' } = useParams();
  const { state, retry } = useCommunity(roomId);
  const [updated, setUpdated] = useState<Community | null>(null);
  // AC-F15-07: vừa được trao quyền chủ thì hiện ngay các nút của chủ. Lỗi mạng thì giữ nguyên trang đang xem.
  useGroupRoleChanged('COMMUNITY', roomId, () => {
    communitiesApi.getCommunity(roomId).then(setUpdated, () => undefined);
  });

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
