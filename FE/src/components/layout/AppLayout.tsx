import { useEffect, useRef, useState, type FormEvent } from 'react';
import { BellOff, Bookmark, MessageCircle, SlidersHorizontal } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router';
import iconSearch from '../../assets/figma/header-search.svg';
import iconChevron from '../../assets/figma/nav-chevron.svg';
import iconCommunity from '../../assets/figma/nav-community.svg';
import iconCreatePost from '../../assets/figma/nav-create-post.svg';
import iconFeed from '../../assets/figma/nav-feed.svg';
import iconHelp from '../../assets/figma/nav-help.svg';
import iconPlusCircle from '../../assets/figma/nav-plus-circle.svg';
import iconPlus from '../../assets/figma/nav-plus.svg';
import iconProject from '../../assets/figma/nav-project.svg';
import iconSettings from '../../assets/figma/nav-settings.svg';
import iconStudy from '../../assets/figma/nav-study.svg';
import { useAuth } from '../../features/auth';
import {
  CreateSpaceDialog,
  isMuted,
  setRealtimeUser,
  useGroupUnread,
  useMyRooms,
  useNotificationSettings,
  type RoomSummary,
} from '../../features/chat';
import { CreateCommunityDialog, useMyCommunities, type Community } from '../../features/communities';
import { useConversations } from '../../features/friends';
import { NotificationBell } from '../../features/notifications';
import { useProfile } from '../../features/profiles';
import {
  AdvancedFilterModal,
  FILTER_KEYS,
  filtersForTab,
  filtersFromParams,
  searchTabSchema,
  type SearchFilters,
} from '../../features/search';
import { Avatar, IconMenu, IconSearch, IconShieldCheck, IconUserPlus, ThemeToggle } from '../../shared/ui';
import styles from './AppLayout.module.css';
import { NAV_ID, NavToggle, ShellFrame, useCollapsedTitle, useNavShell } from './nav-shell';

/** Thông báo của nhóm ở thanh trái: số tin mới chưa xem, hoặc đang tắt tiếng. */
interface RoomStatus {
  unread: number;
  muted: boolean;
}

function RoomLink({ room, status }: { room: RoomSummary; status?: RoomStatus }) {
  const isSpace = room.kind === 'SPACE';
  const titleWhenCollapsed = useCollapsedTitle();
  const unread = status?.unread ?? 0;
  return (
    <NavLink
      to={`/${isSpace ? 'spaces' : 'communities'}/${room.id}`}
      title={titleWhenCollapsed(room.name)}
      className={({ isActive }) => [isSpace ? styles.spaceLink : styles.subLink, isActive && styles.subActive].filter(Boolean).join(' ')}
    >
      <span className={styles.subLabel}>
        {isSpace && <img src={room.badge.tone === 'green' ? iconProject : iconStudy} alt="" />}
        <span className={`${styles.ellipsis} ${styles.label}`}>{room.name}</span>
      </span>
      {status?.muted && <BellOff size={14} className={styles.mutedIcon} aria-label="Đã tắt thông báo" />}
      {unread > 0 ? (
        <span className={styles.navBadge} aria-label={`${unread} tin mới`}>
          {unread > 99 ? '99+' : unread}
        </span>
      ) : (
        <span className={`${styles.tag} ${styles[room.badge.tone]}`}>{room.badge.text}</span>
      )}
    </NavLink>
  );
}

const navLinkClass = ({ isActive }: { isActive: boolean }) => (isActive ? `${styles.link} ${styles.active}` : styles.link);

const COMMUNITY_TAG_TONE = { UNIVERSITY: 'muted', SUBJECT: 'purple', INTEREST: 'green' } as const;

/** Cộng đồng ở thanh trái: nhãn là mã môn, tên trường hoặc "Sở thích"; màu theo loại cộng đồng. */
function toRoomSummary(community: Community): RoomSummary {
  const text = community.subjectCode ?? community.university?.shortName ?? 'Sở thích';
  return { id: community.id, kind: 'COMMUNITY', name: community.name, badge: { text, tone: COMMUNITY_TAG_TONE[community.type] } };
}

function Sidebar() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const nav = useNavShell();
  const titleWhenCollapsed = useCollapsedTitle();
  const { state } = useMyRooms();
  const { state: myCommunities } = useMyCommunities();
  const [communitiesOpen, setCommunitiesOpen] = useState(true);
  const [creatingCommunity, setCreatingCommunity] = useState(false);
  const [creatingSpace, setCreatingSpace] = useState(false);
  const { state: conversations } = useConversations();
  // Giữ số cũ trong lúc tải lại (mỗi tin mới tải lại danh sách) để số không nháy
  const lastUnread = useRef(0);
  if (conversations.status === 'success') lastUnread.current = conversations.data.filter((item) => item.unread).length;
  const unreadDirect = lastUnread.current;
  // Giữ danh sách cũ trong lúc tải lại sau khi tham gia/rời, để thanh trái không bị nháy trống
  const lastCommunities = useRef<RoomSummary[]>([]);
  if (myCommunities.status === 'success') lastCommunities.current = myCommunities.data.map(toRoomSummary);
  const communities = lastCommunities.current;
  const spaces = state.status === 'success' ? state.data.filter((room) => room.kind === 'SPACE') : [];
  const { countOf } = useGroupUnread();
  const notify = useNotificationSettings(user?.id ?? null);
  const statusOf = (room: RoomSummary): RoomStatus => ({
    unread: countOf(room.kind, room.id),
    muted: isMuted(notify.get(room.kind, room.id)),
  });

  // Đang thu gọn thì bấm "Cộng đồng" sẽ mở rộng thanh trái để thấy danh sách
  const toggleCommunities = () => {
    if (nav?.collapsed) {
      nav.expand();
      setCommunitiesOpen(true);
      return;
    }
    setCommunitiesOpen((open) => !open);
  };

  return (
    <aside id={NAV_ID} className={styles.aside} aria-label="Điều hướng chính">
      <nav className={styles.nav}>
        <div className={styles.section}>
          <span className={styles.label}>Điều hướng</span>
          <NavToggle />
        </div>
        <NavLink to="/" end className={navLinkClass} title={titleWhenCollapsed('Bảng tin')}>
          <img src={iconFeed} alt="" />
          <span className={styles.label}>Bảng tin</span>
        </NavLink>
        <NavLink to="/me/requests" className={navLinkClass} title={titleWhenCollapsed('Lời mời & yêu cầu')}>
          <IconUserPlus size={16} />
          <span className={styles.label}>Lời mời &amp; yêu cầu</span>
        </NavLink>
        <NavLink
          to="/messages"
          className={navLinkClass}
          title={titleWhenCollapsed(unreadDirect ? `Tin nhắn (${unreadDirect} chưa đọc)` : 'Tin nhắn')}
        >
          <MessageCircle size={16} aria-hidden="true" />
          <span className={styles.label}>Tin nhắn</span>
          {unreadDirect > 0 && (
            <span className={styles.navBadge} aria-label={`${unreadDirect} cuộc trò chuyện chưa đọc`}>
              {unreadDirect}
            </span>
          )}
        </NavLink>
        <NavLink to="/saved" className={navLinkClass} title={titleWhenCollapsed('Đã lưu')}>
          <Bookmark size={16} aria-hidden="true" />
          <span className={styles.label}>Đã lưu</span>
        </NavLink>
        {user?.role === 'ADMIN' && (
          <NavLink to="/admin" className={styles.link} title={titleWhenCollapsed('Quản trị hệ thống')}>
            <IconShieldCheck size={16} />
            <span className={styles.label}>Quản trị hệ thống</span>
          </NavLink>
        )}

        <button
          type="button"
          className={`${styles.link} ${styles.groupToggle}`}
          aria-expanded={communitiesOpen && !nav?.collapsed}
          onClick={toggleCommunities}
          title={titleWhenCollapsed(`Cộng đồng (${communities.length})`)}
        >
          <span className={styles.subLabel}>
            <img src={iconCommunity} alt="" />
            <span className={styles.label}>Cộng đồng</span>
          </span>
          <span className={styles.count}>
            {communities.length}
            <img src={iconChevron} alt="" className={communitiesOpen ? styles.chevronOpen : undefined} />
          </span>
        </button>
        {communitiesOpen && (
          <div className={styles.subList}>
            {communities.map((room) => (
              <RoomLink key={room.id} room={room} status={statusOf(room)} />
            ))}
            <NavLink to="/communities" end className={styles.allCommunities}>
              Xem tất cả cộng đồng
            </NavLink>
            <button type="button" className={styles.createCommunity} onClick={() => setCreatingCommunity(true)}>
              <img src={iconPlusCircle} alt="" />
              Tạo cộng đồng
            </button>
          </div>
        )}

        <div className={`${styles.section} ${styles.sectionSpaced}`}>
          <span className={styles.label}>Không gian nhóm</span>
          <button
            type="button"
            className={styles.sectionAction}
            onClick={() => setCreatingSpace(true)}
            aria-label="Tạo không gian nhóm"
            title="Tạo không gian nhóm"
          >
            <img src={iconPlus} alt="" />
          </button>
        </div>
        {spaces.map((room) => (
          <RoomLink key={room.id} room={room} status={statusOf(room)} />
        ))}
        <NavLink to="/spaces" end className={`${styles.allCommunities} ${styles.allSpaces} ${styles.hideWhenCollapsed}`}>
          <span className={styles.label}>{spaces.length ? 'Xem tất cả nhóm' : 'Tạo hoặc xem nhóm'}</span>
        </NavLink>
      </nav>

      <div className={styles.asideFooter}>
        <button
          type="button"
          className={styles.createBtn}
          onClick={() => navigate('/', { state: { compose: true } })}
          title={titleWhenCollapsed('Tạo bài viết')}
        >
          <img src={iconCreatePost} alt="" />
          <span className={styles.label}>Tạo bài viết</span>
        </button>
        <div className={styles.footerLinks}>
          <span title="Cài đặt (sắp có)">
            <img src={iconSettings} alt="" />
            <span className={styles.label}>Cài đặt</span>
          </span>
          <span title="Trợ giúp (sắp có)">
            <img src={iconHelp} alt="" />
            <span className={styles.label}>Trợ giúp</span>
          </span>
        </div>
      </div>
      {creatingCommunity && <CreateCommunityDialog onClose={() => setCreatingCommunity(false)} />}
      {creatingSpace && <CreateSpaceDialog onClose={() => setCreatingSpace(false)} />}
    </aside>
  );
}

/** Header dùng chung cho khung sinh viên và khung Admin. */
export function AppHeader() {
  const { user, logout } = useAuth();
  const { state } = useProfile('me');
  const navigate = useNavigate();
  const nav = useNavShell();
  const [menuOpen, setMenuOpen] = useState(false);
  const profile = state.status === 'success' ? state.data : null;
  const name = profile?.fullName ?? user?.fullName ?? '';
  const subline = [profile?.cohort, profile?.major?.name].filter(Boolean).join(' - ');

  // Socket realtime gắn với người đang đăng nhập: đổi tài khoản thì kết nối lại bằng phiên mới
  useEffect(() => setRealtimeUser(user?.id ?? null), [user?.id]);

  // Lối vào duy nhất của trang Khám phá (/search). Đang ở đó thì ô hiện từ khóa hiện tại, tìm lại vẫn giữ tab + bộ lọc
  const location = useLocation();
  const onSearchPage = location.pathname === '/search';
  const currentParams = new URLSearchParams(onSearchPage ? location.search : '');
  const currentQuery = currentParams.get('q') ?? '';
  const parsedTab = searchTabSchema.safeParse(currentParams.get('tab'));
  const currentTab = parsedTab.success ? parsedTab.data : 'posts';
  const currentFilters = filtersFromParams(currentParams);
  const appliedFilterCount = FILTER_KEYS.filter((key) => filtersForTab(currentFilters, currentTab)[key]).length;
  const queryRef = useRef<HTMLInputElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);

  // Áp dụng bộ lọc: giữ từ khóa đang gõ và tab hiện tại, thay toàn bộ bộ lọc cũ
  const applyFilters = (filters: SearchFilters) => {
    const params = new URLSearchParams();
    const query = queryRef.current?.value.trim();
    if (query) params.set('q', query);
    if (currentParams.get('tab')) params.set('tab', currentTab);
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    navigate(params.size ? `/search?${params}` : '/search');
  };

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get('q')?.toString().trim() ?? '';
    const params = new URLSearchParams(onSearchPage ? location.search : '');
    if (query) params.set('q', query);
    else params.delete('q');
    navigate(params.size ? `/search?${params}` : '/search');
  };

  return (
    <header className={styles.header}>
      {nav && (
        <button
          type="button"
          className={`${styles.headerIcon} ${styles.menuButton}`}
          onClick={nav.openDrawer}
          aria-label="Mở menu điều hướng"
          aria-expanded={nav.drawerOpen}
          aria-controls={NAV_ID}
        >
          <IconMenu />
        </button>
      )}
      <Link to="/" className={styles.logo}>
        UniSpace
      </Link>
      <form className={styles.search} role="search" onSubmit={search} key={currentQuery}>
        <img src={iconSearch} alt="" className={styles.searchIcon} />
        <input
          ref={queryRef}
          name="q"
          type="search"
          defaultValue={currentQuery}
          maxLength={120}
          placeholder="Tìm kiếm bài viết, bạn học, cộng đồng, nhóm..."
          aria-label="Tìm kiếm"
        />
        <button type="submit" className={styles.searchSubmit}>
          Tìm kiếm
        </button>
        <button
          type="button"
          className={styles.searchFilter}
          onClick={() => setFilterOpen(true)}
          aria-label={appliedFilterCount ? `Bộ lọc nâng cao (${appliedFilterCount} đang áp dụng)` : 'Bộ lọc nâng cao'}
          title="Bộ lọc nâng cao"
        >
          <SlidersHorizontal size={16} aria-hidden="true" />
          {appliedFilterCount > 0 && <span className={styles.searchFilterCount}>{appliedFilterCount}</span>}
        </button>
      </form>
      {filterOpen && (
        <AdvancedFilterModal
          tab={currentTab}
          value={currentFilters}
          onApply={applyFilters}
          onClose={() => setFilterOpen(false)}
        />
      )}
      <div className={styles.headerRight}>
        <Link to="/search" className={`${styles.headerIcon} ${styles.searchShortcut}`} aria-label="Tìm kiếm">
          <IconSearch />
        </Link>
        <ThemeToggle className={`${styles.headerIcon} ${styles.themeToggle}`} />
        <NotificationBell className={styles.headerIcon} />
        <span className={styles.divider} aria-hidden="true" />
        <div className={styles.userWrap}>
          <button
            type="button"
            className={styles.user}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <span className={styles.userText}>
              <span className={styles.userName}>{name}</span>
              {subline && <span className={styles.userSub}>{subline}</span>}
            </span>
            <Avatar name={name || '?'} src={profile?.avatarUrl} className={styles.userAvatar} />
          </button>
          {menuOpen && (
            <div className={styles.menu} role="menu" onClick={() => setMenuOpen(false)}>
              <Link role="menuitem" to="/profile/me">
                Hồ sơ của tôi
              </Link>
              <button role="menuitem" type="button" onClick={() => void logout()}>
                Đăng xuất
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

/** Khung chung sau đăng nhập: Header + thanh điều hướng trái + nội dung trang. */
export function AppLayout() {
  return <ShellFrame sidebar={<Sidebar />} />;
}
