import { useRef, useState, type FormEvent } from 'react';
import { Link, NavLink, useNavigate } from 'react-router';
import iconBell from '../../assets/figma/header-bell.svg';
import iconMessage from '../../assets/figma/header-message.svg';
import iconSearch from '../../assets/figma/header-search.svg';
import iconChevron from '../../assets/figma/nav-chevron.svg';
import iconCommunity from '../../assets/figma/nav-community.svg';
import iconCreatePost from '../../assets/figma/nav-create-post.svg';
import iconExplore from '../../assets/figma/nav-explore.svg';
import iconFeed from '../../assets/figma/nav-feed.svg';
import iconHelp from '../../assets/figma/nav-help.svg';
import iconPlusCircle from '../../assets/figma/nav-plus-circle.svg';
import iconPlus from '../../assets/figma/nav-plus.svg';
import iconProject from '../../assets/figma/nav-project.svg';
import iconSettings from '../../assets/figma/nav-settings.svg';
import iconStudy from '../../assets/figma/nav-study.svg';
import { useAuth } from '../../features/auth';
import { useMyRooms, type RoomSummary } from '../../features/chat';
import { useMyCommunities, type Community } from '../../features/communities';
import { useProfile } from '../../features/profiles';
import { Avatar, IconMenu, IconSearch, IconShieldCheck, IconUserPlus, ThemeToggle } from '../../shared/ui';
import styles from './AppLayout.module.css';
import { NAV_ID, NavToggle, ShellFrame, useCollapsedTitle, useNavShell } from './nav-shell';

function RoomLink({ room }: { room: RoomSummary }) {
  const isSpace = room.kind === 'SPACE';
  const titleWhenCollapsed = useCollapsedTitle();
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
      <span className={`${styles.tag} ${styles[room.badge.tone]}`}>{room.badge.text}</span>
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
  // Giữ danh sách cũ trong lúc tải lại sau khi tham gia/rời, để thanh trái không bị nháy trống
  const lastCommunities = useRef<RoomSummary[]>([]);
  if (myCommunities.status === 'success') lastCommunities.current = myCommunities.data.map(toRoomSummary);
  const communities = lastCommunities.current;
  const spaces = state.status === 'success' ? state.data.filter((room) => room.kind === 'SPACE') : [];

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
          <span className={styles.label}>ĐIỀU HƯỚNG</span>
          <NavToggle />
        </div>
        <NavLink to="/" end className={navLinkClass} title={titleWhenCollapsed('Bảng tin')}>
          <img src={iconFeed} alt="" />
          <span className={styles.label}>Bảng tin</span>
        </NavLink>
        <NavLink to="/search" className={navLinkClass} title={titleWhenCollapsed('Khám phá & Tìm kiếm')}>
          <img src={iconExplore} alt="" />
          <span className={styles.label}>Khám phá &amp; Tìm kiếm</span>
        </NavLink>
        <NavLink to="/me/requests" className={navLinkClass} title={titleWhenCollapsed('Lời mời & yêu cầu')}>
          <IconUserPlus size={16} />
          <span className={styles.label}>Lời mời &amp; yêu cầu</span>
        </NavLink>
        {user?.role === 'ADMIN' && (
          <NavLink to="/admin/users" className={styles.link} title={titleWhenCollapsed('Quản trị hệ thống')}>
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
              <RoomLink key={room.id} room={room} />
            ))}
            <NavLink to="/communities" end className={styles.allCommunities}>
              Xem tất cả cộng đồng
            </NavLink>
            <span className={styles.createCommunity} title="Sắp có">
              <img src={iconPlusCircle} alt="" />
              Tạo cộng đồng
            </span>
          </div>
        )}

        <p className={`${styles.section} ${styles.sectionSpaced}`}>
          <span className={styles.label}>KHÔNG GIAN NHÓM</span>
          <img src={iconPlus} alt="" className={styles.sectionAction} />
        </p>
        {spaces.map((room) => (
          <RoomLink key={room.id} room={room} />
        ))}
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

  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = new FormData(event.currentTarget).get('q')?.toString().trim() ?? '';
    navigate(query ? `/search?q=${encodeURIComponent(query)}` : '/search');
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
      <form className={styles.search} role="search" onSubmit={search}>
        <img src={iconSearch} alt="" className={styles.searchIcon} />
        <input name="q" type="search" placeholder="Tìm kiếm môn học, project, đồng đội, giảng viên..." aria-label="Tìm kiếm" />
      </form>
      <div className={styles.headerRight}>
        <Link to="/search" className={`${styles.headerIcon} ${styles.searchShortcut}`} aria-label="Tìm kiếm">
          <IconSearch />
        </Link>
        <ThemeToggle className={`${styles.headerIcon} ${styles.themeToggle}`} />
        <button type="button" className={styles.headerIcon} aria-label="Tin nhắn">
          <img src={iconMessage} alt="" />
        </button>
        <button type="button" className={styles.headerIcon} aria-label="Thông báo (có thông báo mới)">
          <img src={iconBell} alt="" />
          <span className={styles.bellDot} />
        </button>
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
