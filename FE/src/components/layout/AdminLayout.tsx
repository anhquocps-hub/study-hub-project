import { Link, NavLink } from 'react-router';
import iconFeed from '../../assets/figma/nav-feed.svg';
import { IconArrowLeft, INERT_PROPS } from '../../shared/ui';
import shell from './AppLayout.module.css';
import styles from './AdminLayout.module.css';
import { NAV_ID, NavToggle, ShellFrame, useCollapsedTitle } from './nav-shell';

/** Các mục quản trị theo Figma (33:819). Chỉ mục 3 đã làm; các mục còn lại hiển thị nhưng chưa hoạt động. */
const ADMIN_SECTIONS: { no: number; label: string; to?: string; badge?: { text: string; tone: 'green' | 'red' } }[] = [
  { no: 1, label: 'Tổng quan & Thống kê' },
  { no: 2, label: 'Quản lý nhóm & Cộng đồng', badge: { text: '4 mới', tone: 'green' } },
  { no: 3, label: 'Quản lý người dùng', to: '/admin/users' },
  { no: 4, label: 'Quản lý bài & Kiểm duyệt' },
  { no: 5, label: 'Xử lý báo cáo vi phạm', badge: { text: '9', tone: 'red' } },
];

function AdminSidebar() {
  const titleWhenCollapsed = useCollapsedTitle();
  return (
    <aside id={NAV_ID} className={shell.aside} aria-label="Điều hướng quản trị">
      <nav className={shell.nav}>
        <div className={shell.section}>
          <span className={shell.label}>ĐIỀU HƯỚNG CHUNG</span>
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
          <span className={shell.label}>QUẢN TRỊ HỆ THỐNG</span>
          <span className={`${styles.coreTag} ${shell.hideWhenCollapsed}`}>ADMIN CORE</span>
        </p>
        {ADMIN_SECTIONS.map((section) => {
          const badge = section.badge && (
            <span className={`${styles.badge} ${styles[section.badge.tone]}`}>{section.badge.text}</span>
          );
          const text = (
            <span className={styles.itemText}>
              <span className={styles.itemNo}>{section.no}</span>
              <span className={shell.label}>{section.label}</span>
            </span>
          );
          const title = titleWhenCollapsed(`${section.no}. ${section.label}`);
          return section.to ? (
            <NavLink
              key={section.label}
              to={section.to}
              title={title}
              className={({ isActive }) => `${shell.link} ${styles.item} ${isActive ? styles.itemActive : ''}`}
            >
              {text}
              {badge}
            </NavLink>
          ) : (
            <span key={section.label} className={`${shell.link} ${shell.soon} ${styles.item}`} {...INERT_PROPS} title={title ? `${title} (sắp có)` : INERT_PROPS.title}>
              {text}
              {badge}
            </span>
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
