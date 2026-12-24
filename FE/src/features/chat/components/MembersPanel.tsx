import { Crown } from 'lucide-react';
import { Link } from 'react-router';
import { Avatar, Skeleton } from '../../../shared/ui';
import { useChannelMembers } from '../hooks/useGroupRealtime';
import { ROLE_LABELS, type ChannelMember } from '../model/chat-schemas';
import styles from './MembersPanel.module.css';

function MemberRow({ member, online }: { member: ChannelMember; online: boolean }) {
  const roleLabel = member.role && member.role !== 'MEMBER' ? ROLE_LABELS[member.role] : null;
  return (
    <li>
      <Link to={`/users/${member.id}`} className={online ? styles.row : `${styles.row} ${styles.offline}`}>
        <span className={styles.avatarWrap}>
          <Avatar name={member.fullName} src={member.avatarUrl} className={styles.avatar} decorative />
          {online && <span className={styles.dot} aria-hidden="true" />}
        </span>
        <span className={styles.name}>{member.fullName}</span>
        {member.role === 'OWNER' && <Crown size={14} className={styles.crown} aria-hidden="true" />}
        {roleLabel && <span className={styles.srOnly}>, {roleLabel}</span>}
        <span className={styles.srOnly}>, {online ? 'đang trực tuyến' : 'ngoại tuyến'}</span>
      </Link>
    </li>
  );
}

function Group({ title, count, members, online }: { title: string; count: number; members: ChannelMember[]; online: boolean }) {
  if (count === 0) return null;
  const hidden = count - members.length;
  return (
    <section className={styles.group} aria-label={`${title}: ${count} người`}>
      <h3 className={styles.groupTitle}>
        {title} — {count.toLocaleString('vi-VN')}
      </h3>
      <ul className={styles.list}>
        {members.map((member) => (
          <MemberRow key={member.id} member={member} online={online} />
        ))}
      </ul>
      {hidden > 0 && <p className={styles.more}>và {hidden.toLocaleString('vi-VN')} người khác</p>}
    </section>
  );
}

/** Cột thành viên bên phải màn chat (kiểu Discord): Trực tuyến / Ngoại tuyến, cập nhật realtime. */
export function MembersPanel({ channelId, className }: { channelId: string; className?: string }) {
  const { state, data, retry } = useChannelMembers(channelId);
  return (
    <aside className={className ? `${styles.panel} ${className}` : styles.panel} aria-label="Danh sách thành viên">
      {state.status === 'loading' && (
        <div className={styles.loading} role="status" aria-label="Đang tải thành viên">
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} height="36px" />
          ))}
        </div>
      )}
      {state.status === 'error' && (
        <p className={styles.error} role="alert">
          Không tải được thành viên.{' '}
          <button type="button" className={styles.retry} onClick={retry}>
            Thử lại
          </button>
        </p>
      )}
      {data && (
        <>
          <Group title="Trực tuyến" count={data.onlineCount} members={data.online} online />
          <Group title="Ngoại tuyến" count={data.offlineCount} members={data.offline} online={false} />
        </>
      )}
    </aside>
  );
}
