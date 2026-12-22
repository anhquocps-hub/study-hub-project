import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import iconBell from '../../../assets/figma/header-bell.svg';
import { timeAgo } from '../../posts';
import { Avatar } from '../../../shared/ui';
import { useNotifications } from '../hooks/useNotifications';
import { describe, targetOf, type Notification } from '../model/notification-schemas';
import styles from './NotificationBell.module.css';

/** Chuông trên header: số chưa đọc, bấm mở danh sách; bấm một thông báo thì đánh dấu đã đọc và đi tới nơi liên quan. */
export function NotificationBell({ className }: { className?: string }) {
  const { items, unreadCount, status, markRead, retry } = useNotifications(true);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const openItem = (n: Notification) => {
    if (!n.read) void markRead([n.id]);
    setOpen(false);
    navigate(targetOf(n));
  };

  const label = unreadCount > 0 ? `Thông báo (${unreadCount} chưa đọc)` : 'Thông báo';

  return (
    <div className={styles.wrap} ref={wrapRef}>
      <button
        type="button"
        className={className}
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <img src={iconBell} alt="" />
        {unreadCount > 0 && (
          <span className={styles.badge} aria-hidden="true">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <section className={styles.panel} aria-label="Danh sách thông báo">
          <header className={styles.head}>
            <h2 className={styles.title}>Thông báo</h2>
            {unreadCount > 0 && (
              <button type="button" className={styles.linkBtn} onClick={() => void markRead()}>
                Đánh dấu đã đọc tất cả
              </button>
            )}
          </header>
          {status === 'loading' && <p className={styles.empty}>Đang tải…</p>}
          {status === 'error' && (
            <p className={styles.empty}>
              Không tải được thông báo.{' '}
              <button type="button" className={styles.linkBtn} onClick={retry}>
                Thử lại
              </button>
            </p>
          )}
          {status === 'ready' && items.length === 0 && <p className={styles.empty}>Chưa có thông báo nào.</p>}
          {status === 'ready' && items.length > 0 && (
            <ul className={styles.list}>
              {items.map((n) => {
                const text = describe(n);
                return (
                  <li key={n.id}>
                    <button type="button" className={n.read ? styles.item : `${styles.item} ${styles.unread}`} onClick={() => openItem(n)}>
                      <Avatar name={n.actor?.fullName ?? '?'} src={n.actor?.avatarUrl} className={styles.avatar} />
                      <span className={styles.body}>
                        <span className={styles.text}>
                          {text.actor && <strong>{text.actor}</strong>}
                          {text.before}
                          <strong>{text.group}</strong>
                          {text.after}
                        </span>
                        <span className={styles.time}>{timeAgo(n.createdAt)}</span>
                      </span>
                      {!n.read && <span className={styles.dot} aria-label="Chưa đọc" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
