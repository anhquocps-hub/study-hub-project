import { useSearchParams } from 'react-router';
import { FriendRequestsList } from '../features/friends';
import { MyRequestsView } from '../features/posts';
import styles from './PostDetailPage.module.css';

/** /me/requests: lời mời vào nhóm, yêu cầu tham gia đã gửi (F07) và lời mời kết bạn (?tab=friends). */
export function MyRequestsPage() {
  const [params] = useSearchParams();
  return (
    <main className={styles.page}>
      <MyRequestsView
        key={params.get('tab') ?? ''}
        initialTab={params.get('tab') === 'friends' ? 'extra' : 'invitations'}
        extraTab={{ label: 'Kết bạn', content: <FriendRequestsList /> }}
      />
    </main>
  );
}
