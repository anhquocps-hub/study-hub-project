import { useParams } from 'react-router';
import { ChatWorkspace, SpaceSettings, useChatRoom, useGroupRoleChanged, type ChatRoom } from '../features/chat';
import { ErrorState, Skeleton } from '../shared/ui';
import styles from './ChatRoomPage.module.css';

/** Trang chat: /spaces/:roomId (chat nhóm) và /communities/:roomId (chat cộng đồng). */
export function ChatRoomPage({ kind }: { kind: ChatRoom['kind'] }) {
  const { roomId = '' } = useParams();
  const { state, retry, refresh } = useChatRoom(kind, roomId);
  useGroupRoleChanged(kind, roomId, refresh);

  if (state.status === 'loading')
    return (
      <div className={styles.loading} role="status" aria-label="Đang tải phòng chat">
        <Skeleton height="56px" />
        <Skeleton height="200px" />
      </div>
    );
  if (state.status === 'error')
    return (
      <div className={styles.loading}>
        <ErrorState
          title={state.httpStatus === 404 ? 'Không tìm thấy' : 'Không tải được phòng chat'}
          message={state.message}
          onRetry={state.httpStatus === 404 ? undefined : retry}
        />
      </div>
    );
  const room = state.data;
  return (
    <ChatWorkspace
      key={room.id}
      room={room}
      settingsMenu={kind === 'SPACE' ? <SpaceSettings room={room} onChanged={retry} onRolesChanged={refresh} /> : undefined}
    />
  );
}
