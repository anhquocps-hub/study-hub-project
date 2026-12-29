import type { DirectoryStats } from '../model/admin-user-schemas';
import { EMPTY_CELL, formatCount } from '../model/format';
import styles from './UserDirectory.module.css';

function StatTile({ label, value, aside }: { label: string; value: string; aside?: string }) {
  return (
    <div className={styles.stat}>
      <p className={styles.statLabel}>{label}</p>
      <p className={styles.statValueRow}>
        <span className={styles.statValue}>{value}</span>
        {aside && <span className={styles.statAside}>{aside}</span>}
      </p>
    </div>
  );
}

/** 5 ô thống kê, số liệu từ GET /admin/stats. null thì mỗi ô hiện "—". */
export function DirectoryStatsGrid({ stats }: { stats: DirectoryStats | null }) {
  const show = (value: number | undefined) => (value === undefined ? EMPTY_CELL : formatCount(value));
  return (
    <section className={styles.stats} aria-label="Thống kê người dùng">
      <StatTile label="Tổng người dùng" value={show(stats?.total.value)} aside={stats?.total.delta} />
      <StatTile label="Hoạt động 7 ngày" value={show(stats?.online.value)} aside={stats?.online.ratio} />
      <StatTile label="Bị báo cáo (≥2)" value={show(stats?.warned.value)} aside={stats ? 'Theo dõi' : undefined} />
      <StatTile label="Đã khóa" value={show(stats?.banned.value)} aside={stats?.banned.ratio} />
      <StatTile label="Quản trị viên" value={show(stats?.staff.value)} />
    </section>
  );
}
