import { MyRequestsView } from '../features/posts';
import styles from './PostDetailPage.module.css';

/** /me/requests: lời mời nhận được và yêu cầu tham gia đã gửi (F07). */
export function MyRequestsPage() {
  return (
    <main className={styles.page}>
      <MyRequestsView />
    </main>
  );
}
