import { Link, NavLink } from 'react-router';
import iconFeed from '../../assets/figma/nav-feed.svg';
import { useAdminStats, type AdminStats } from '../../features/admin';
import { IconArrowLeft } from '../../shared/ui';
import shell from './AppLayout.module.css';
import styles from './AdminLayout.module.css';
import { NAV_ID, NavToggle, ShellFrame, useCollapsedTitle } from './nav-shell';

type Badge = { text: string; label: string; tone: 'green' | 'red' };

/** Các mục quản trị theo Figma (33:819). */
const ADMIN_SECTIONS: { no: number; label: string; to: string; badge?: (stats: AdminStats) => Badge | null }[] = [
  { no: 1, label: 'Tổng quan & Thống kê', to: '/admin/overview' },
  {
    no: 2,
    label: 'Quản lý nhóm & Cộng đồng',
    to: '/admin/communities',
    badge: (s) =>
      s.communities.pending > 0
        ? { text: `${s.communities.pending} mới`, label: `${s.communities.pending} cộng đồng chờ duyệt`, tone: 'green' }
        : null,
  },
  { no: 3, label: 'Quản lý người dùng', to: '/admin/users' },
  { no: 4, label: 'Quản lý bài & Kiểm duyệt', to: '/admin/posts' },
  {
    no: 5,
    label: 'Xử lý báo cáo vi phạm',
    to: '/admin/reports',
    badge: (s) =>
      s.reports.open > 0 ? { text: String(s.reports.open), label: `${s.reports.open} báo cáo đang mở`, tone: 'red' } : null,
  },
];

function AdminSidebar() {
  const titleWhenCollapsed = useCollapsedTitle();
  const { state } = useAdminStats();
  const stats = state.status === 'success' ? state.data : null;
  return (
    <aside id={NAV_ID} className={shell.aside} aria-label="Điều hướng quản trị">
      <nav className={shell.nav}>
        <div className={shell.section}>
          <span className={shell.label}>Điều hướng chung</span>
          <NavToggle />
        </div>
        <NavLink to="/" end className={shell.link} title={titleWhenCollapsed('Bảng tin & Khám phá')}>
          <img src={iconFeed} alt="" />
          <span className={shell.label}>Bảng tin &amp; Khám phá</span>
        </NavLink>
        <Link to="/" className={shell.link} title={titleWhenCollapsed('Về giao diện sinh viên')}>
          <IconArrowLeft size={16} />
          <span className={shell.label}>Về giao diện sinh viên</span>
        </Link>

        <p className={`${shell.section} ${styles.adminSection}`}>
          <span className={shell.label}>Quản trị hệ thống</span>
          <span className={`${styles.coreTag} ${shell.hideWhenCollapsed}`}>ADMIN CORE</span>
        </p>
        {ADMIN_SECTIONS.map((section) => {
          const info = stats && section.badge ? section.badge(stats) : null;
          const title = titleWhenCollapsed(`${section.no}. ${section.label}`);
          return (
            <NavLink
              key={section.label}
              to={section.to}
              title={title}
              className={({ isActive }) => `${shell.link} ${styles.item} ${isActive ? styles.itemActive : ''}`}
            >
              <span className={styles.itemText}>
                <span className={styles.itemNo}>{section.no}</span>
                <span className={shell.label}>{section.label}</span>
              </span>
              {info && (
                <span className={`${styles.badge} ${styles[info.tone]}`} aria-label={info.label}>
                  {info.text}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>
    </aside>
  );
}

/** Khung trang Admin: Header chung + thanh điều hướng quản trị + nội dung. */
export function AdminLayout() {
  return <ShellFrame sidebar={<AdminSidebar />} />;
}
