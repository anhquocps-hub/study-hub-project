import { MessageCircle, MessageCirclePlus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { DirectChat } from '../features/chat';
import {
  friendsApi,
  notifyFriendsChanged,
  useConversation,
  useConversations,
  useFriends,
  type Conversation,
} from '../features/friends';
import { timeAgo } from '../features/posts';
import { getErrorMessage } from '../services/http-client';
import { useDocumentVisible } from '../shared/hooks/use-document-visible';
import { Avatar, Button, ButtonLink, EmptyState, ErrorState, Modal, Skeleton, toast } from '../shared/ui';
import styles from './MessagesPage.module.css';

/** Giữ dữ liệu lần tải trước trong lúc tải lại (có tin mới), để danh sách không nháy trống. */
function useLast<T>(state: { status: string; data?: T }) {
  const last = useRef<T | null>(null);
  if (state.status === 'success') last.current = state.data as T;
  return last.current;
}

function ConversationItem({ conversation, active }: { conversation: Conversation; active: boolean }) {
  const last = conversation.lastMessage;
  return (
    <li>
      <Link
        to={`/messages/${conversation.id}`}
        className={active ? `${styles.item} ${styles.itemActive}` : styles.item}
        aria-current={active ? 'page' : undefined}
      >
        <Avatar name={conversation.user.fullName} src={conversation.user.avatarUrl} className={styles.itemAvatar} />
        <span className={styles.itemBody}>
          <span className={styles.itemTop}>
            <span className={conversation.unread ? `${styles.itemName} ${styles.unreadName}` : styles.itemName}>
              {conversation.user.fullName}
            </span>
            {last && <span className={styles.itemTime}>{timeAgo(last.createdAt)}</span>}
          </span>
          <span className={conversation.unread ? `${styles.preview} ${styles.unreadPreview}` : styles.preview}>
            {last ? `${last.fromMe ? 'Bạn: ' : ''}${last.content}` : 'Chưa có tin nhắn'}
          </span>
        </span>
        {conversation.unread && (
          <span className={styles.unreadDot}>
            <span className={styles.srOnly}>Có tin chưa đọc</span>
          </span>
        )}
      </Link>
    </li>
  );
}

/** Chọn một người bạn để bắt đầu (hoặc mở lại) cuộc trò chuyện. */
function NewMessageDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { state, retry } = useFriends();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const open = async (userId: string) => {
    setBusyId(userId);
    try {
      const conversation = await friendsApi.openConversation(userId);
      onClose();
      void navigate(`/messages/${conversation.id}`);
    } catch (error) {
      toast.error(getErrorMessage(error));
      setBusyId(null);
    }
  };

  const friends =
    state.status === 'success'
      ? state.data.filter((friend) => friend.user.fullName.toLowerCase().includes(query.trim().toLowerCase()))
      : [];

  return (
    <Modal title="Nhắn tin mới" onClose={onClose} isBusy={busyId !== null} size="sm">
      {state.status === 'loading' && <Skeleton height="120px" />}
      {state.status === 'error' && <ErrorState title="Không tải được bạn bè" message={state.message} onRetry={retry} />}
      {state.status === 'success' && state.data.length === 0 && (
        <p className={styles.dialogEmpty}>
          Bạn chưa có bạn bè nào. Mở hồ sơ một người (từ bài viết hoặc trang Khám phá) và bấm “Kết bạn”.
        </p>
      )}
      {state.status === 'success' && state.data.length > 0 && (
        <div className={styles.picker}>
          <input
            type="search"
            className={styles.pickerSearch}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm trong danh sách bạn bè…"
            aria-label="Tìm bạn bè"
            autoFocus
          />
          <ul className={styles.pickerList} aria-label="Bạn bè">
            {friends.map((friend) => (
              <li key={friend.user.id}>
                <button
                  type="button"
                  className={styles.pickerItem}
                  onClick={() => void open(friend.user.id)}
                  disabled={busyId !== null}
                >
                  <Avatar name={friend.user.fullName} src={friend.user.avatarUrl} className={styles.itemAvatar} />
                  <span className={styles.itemBody}>
                    <span className={styles.itemName}>{friend.user.fullName}</span>
                    {friend.user.universityName && <span className={styles.preview}>{friend.user.universityName}</span>}
                  </span>
                  {busyId === friend.user.id && <span className={styles.preview}>Đang mở…</span>}
                </button>
              </li>
            ))}
            {friends.length === 0 && <li className={styles.dialogEmpty}>Không có ai khớp “{query}”.</li>}
          </ul>
        </div>
      )}
    </Modal>
  );
}

function ActiveConversation({ conversationId }: { conversationId: string }) {
  const { state, retry } = useConversation(conversationId);
  const conversation = useLast(state);
  if (!conversation)
    return state.status === 'error' ? (
      <div className={styles.placeholder}>
        <ErrorState
          title={state.httpStatus === 404 ? 'Không tìm thấy cuộc trò chuyện' : 'Không tải được cuộc trò chuyện'}
          message={state.message}
          onRetry={state.httpStatus === 404 ? undefined : retry}
        />
      </div>
    ) : (
      <div className={styles.placeholder} role="status" aria-label="Đang tải cuộc trò chuyện">
        <Skeleton height="56px" />
        <Skeleton height="200px" />
      </div>
    );
  return (
    <DirectChat
      key={conversation.channelId}
      channelId={conversation.channelId}
      partner={conversation.user}
      canMessage={conversation.canMessage}
      otherReadAt={conversation.otherReadAt}
      backTo="/messages"
    />
  );
}

/** /messages và /messages/:conversationId — nhắn tin riêng với bạn bè. */
export function MessagesPage() {
  const { conversationId } = useParams();
  const { state, retry } = useConversations();
  const conversations = useLast(state);
  const [composing, setComposing] = useState(false);

  // Đang mở cuộc nào thì đánh dấu đã đọc cuộc đó (kể cả khi có tin mới tới lúc đang xem).
  // Đang ở tab khác thì chưa, chờ tới lúc quay lại (AC-F13-06).
  const isVisible = useDocumentVisible();
  const activeUnread = conversations?.some((item) => item.id === conversationId && item.unread) ?? false;
  useEffect(() => {
    if (!conversationId || !activeUnread || !isVisible) return;
    // Đọc xong thì báo để số tin chưa đọc ở thanh trái tải lại
    friendsApi.markConversationRead(conversationId).then(notifyFriendsChanged, () => undefined);
  }, [conversationId, activeUnread, conversations, isVisible]);

  const items = conversations?.map((item) => (item.id === conversationId ? { ...item, unread: false } : item)) ?? [];

  return (
    <div className={conversationId ? `${styles.page} ${styles.hasActive}` : styles.page}>
      <aside className={styles.listPane} aria-label="Cuộc trò chuyện">
        <div className={styles.listHead}>
          <h1 className={styles.title}>Tin nhắn</h1>
          <button type="button" className={styles.newBtn} onClick={() => setComposing(true)} aria-label="Nhắn tin mới" title="Nhắn tin mới">
            <MessageCirclePlus size={20} aria-hidden="true" />
          </button>
        </div>
        {!conversations && state.status === 'loading' && (
          <div className={styles.listLoading} role="status" aria-label="Đang tải tin nhắn">
            <Skeleton height="56px" />
            <Skeleton height="56px" />
            <Skeleton height="56px" />
          </div>
        )}
        {!conversations && state.status === 'error' && (
          <ErrorState title="Không tải được tin nhắn" message={state.message} onRetry={retry} />
        )}
        {conversations && items.length === 0 && (
          <p className={styles.listEmpty}>Chưa có cuộc trò chuyện nào. Bấm biểu tượng ở trên để nhắn cho một người bạn.</p>
        )}
        {items.length > 0 && (
          <ul className={styles.list}>
            {items.map((item) => (
              <ConversationItem key={item.id} conversation={item} active={item.id === conversationId} />
            ))}
          </ul>
        )}
      </aside>

      <div className={styles.chatPane}>
        {conversationId ? (
          <ActiveConversation key={conversationId} conversationId={conversationId} />
        ) : (
          <div className={styles.placeholder}>
            <EmptyState
              icon={<MessageCircle size={24} aria-hidden="true" />}
              title="Nhắn tin riêng với bạn bè"
              message="Chọn một cuộc trò chuyện bên trái, hoặc bắt đầu cuộc trò chuyện mới với một người bạn."
              action={
                <span className={styles.emptyActions}>
                  <Button onClick={() => setComposing(true)}>Nhắn tin mới</Button>
                  <ButtonLink to="/me/requests?tab=friends" variant="ghost">
                    Lời mời kết bạn
                  </ButtonLink>
                </span>
              }
            />
          </div>
        )}
      </div>

      {composing && <NewMessageDialog onClose={() => setComposing(false)} />}
    </div>
  );
}
