import { Link, useSearchParams } from 'react-router';
import { SchoolVerificationPanel } from '../features/school-verification';
import { IconArrowLeft } from '../shared/ui';
import styles from './ProfilePage.module.css';

/** Chỉ nhận đường dẫn nội bộ cho `next`, tránh chuyển hướng ra trang ngoài. */
function safeNext(value: string | null): string | null {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : null;
}

/** F14 — trang xác minh trường: /profile/verify-school?next=/communities/:id */
export function SchoolVerificationPage() {
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  return (
    <main className={styles.page}>
      <Link to={next ?? '/profile/me'} className={styles.back}>
        <IconArrowLeft size={16} /> {next ? 'Quay lại' : 'Hồ sơ của tôi'}
      </Link>
      <SchoolVerificationPanel next={next} />
    </main>
  );
}
