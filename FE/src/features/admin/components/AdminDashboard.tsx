import { Link } from 'react-router';
import { Skeleton } from '../../../shared/ui';
import { useAdminStats } from '../hooks/useAdminStats';
import type { AdminStats } from '../model/admin-schemas';
import styles from './Admin.module.css';
import { AdminHeader, ListError } from './AdminParts';

type Tone = 'accent' | 'green' | 'red' | 'purple' | 'amber';

function Stat({ label, value, hint, tone = 'accent' }: { label: string; value: number; hint: string; tone?: Tone }) {
  return (
    <div className={styles.stat}>
      <p className={styles.statLabel}>{label}</p>
      <p className={`${styles.statValue} ${styles[`tone_${tone}`]}`}>{value.toLocaleString('vi-VN')}</p>
      <p className={styles.statHint}>{hint}</p>
    </div>
  );
}

const WEEKDAY = new Intl.DateTimeFormat('vi-VN', { weekday: 'short', timeZone: 'UTC' });

/** Biểu đồ cột thuần CSS: 7 ngày, có số trên mỗi cột và bảng ẩn cho trình đọc màn hình. */
function PostsChart({ days }: { days: AdminStats['postsByDay'] }) {
  const max = Math.max(1, ...days.map((d) => d.count));
  const label = (date: string) => {
    const [, m, d] = date.split('-');
    return `${WEEKDAY.format(new Date(`${date}T00:00:00Z`))} ${d}/${m}`;
  };
  return (
    <section className={styles.card} aria-labelledby="posts-chart-title">
      <h2 id="posts-chart-title" className={styles.cardTitle}>
        Bài đăng 7 ngày qua
      </h2>
      <div className={styles.chart} aria-hidden="true">
        {days.map((d) => (
          <div key={d.date} className={styles.barCol}>
            <span className={styles.barValue}>{d.count}</span>
            <span className={styles.barTrack}>
              <span className={styles.bar} style={{ height: `${(d.count / max) * 100}%` }} />
            </span>
            <span className={styles.barLabel}>{label(d.date)}</span>
          </div>
        ))}
      </div>
      <table className={styles.srOnly}>
        <caption>Số bài đăng theo ngày</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <th scope="row">{label(d.date)}</th>
              <td>{d.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Shortcut({ to, label, count, urgent }: { to: string; label: string; count?: number; urgent?: boolean }) {
  return (
    <Link to={to} className={styles.shortcut}>
      {label}
      {count !== undefined && <span className={urgent && count > 0 ? `${styles.count} ${styles.countRed}` : styles.count}>{count}</span>}
    </Link>
  );
}

/** Trang "Tổng quan & Thống kê" (PRD mục 31, AC-F12-04). */
export function AdminDashboard() {
  const { state, retry } = useAdminStats();
  return (
    <div className={styles.page}>
      <AdminHeader eyebrow="PRD SEC. 31 • STATISTICS" title="Tổng quan & Thống kê" description="Số liệu toàn hệ thống và các việc đang chờ quản trị viên xử lý." />
      {state.status === 'loading' && (
        <div className={styles.statGrid} role="status" aria-label="Đang tải thống kê">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} height="104px" />
          ))}
        </div>
      )}
      {state.status === 'error' && <ListError title="Không tải được thống kê" message={state.message} onRetry={retry} />}
      {state.status === 'success' && <DashboardBody stats={state.data} />}
    </div>
  );
}

function DashboardBody({ stats }: { stats: AdminStats }) {
  const { users, posts, communities, spaces, reports } = stats;
  return (
    <>
      <section className={styles.statGrid} aria-label="Số liệu hệ thống">
        <Stat label="Tổng người dùng" value={users.total} hint={`+${users.new7d} trong 7 ngày`} />
        <Stat label="Hoạt động 7 ngày" value={users.active7d} hint="Có đăng nhập trong 7 ngày" tone="green" />
        <Stat label="Tài khoản bị khóa" value={users.banned} hint={`${users.reported} người đang bị báo cáo nhiều lần`} tone="red" />
        <Stat label="Bài viết" value={posts.total} hint={`+${posts.new7d} trong 7 ngày • ${posts.removed} đã gỡ`} />
        <Stat label="Cộng đồng" value={communities.total} hint={`${communities.pending} đang chờ duyệt`} tone="purple" />
        <Stat label="Nhóm (Space)" value={spaces.total} hint="Đang hoạt động" tone="purple" />
        <Stat label="Báo cáo chờ xử lý" value={reports.pending} hint={`${reports.open} báo cáo đang mở`} tone={reports.pending ? 'red' : 'green'} />
        <Stat label="Quản trị viên" value={users.admins} hint="Tài khoản có quyền ADMIN" tone="amber" />
      </section>
      <div className={styles.twoCol}>
        <PostsChart days={stats.postsByDay} />
        <section className={styles.card} aria-labelledby="todo-title">
          <h2 id="todo-title" className={styles.cardTitle}>
            Việc cần làm
          </h2>
          <div className={styles.shortcutList}>
            <Shortcut to="/admin/reports" label="Báo cáo đang mở" count={reports.open} urgent />
            <Shortcut to="/admin/communities?status=PENDING_APPROVAL" label="Cộng đồng chờ duyệt" count={communities.pending} urgent />
            <Shortcut to="/admin/posts?reported=true" label="Bài viết đang bị báo cáo" />
            <Shortcut to="/admin/users?status=BANNED" label="Tài khoản bị khóa" count={users.banned} />
          </div>
        </section>
      </div>
    </>
  );
}
