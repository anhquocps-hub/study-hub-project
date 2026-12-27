import { ChevronLeft } from 'lucide-react';
import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../../auth';
import { Avatar, ErrorState, Skeleton } from '../../../shared/ui';
import { useChannelMessages, type ChatMessage } from '../hooks/useChat';
import { useReadReceipts } from '../hooks/useReadReceipts';
import { useTyping } from '../hooks/useTyping';
import { ChatComposer } from './ChatComposer';
import { continuesGroup, MessageItem } from './MessageItem';
import { SeenLabel } from './ReadReceipts';
import { TypingIndicator } from './TypingIndicator';
import styles from './ChatWorkspace.module.css';

const NEAR_BOTTOM = 80;
const NEAR_TOP = 60;

interface DirectChatProps {
  channelId: string;
  /** Người đang trò chuyện cùng. */
  partner: { id: string; fullName: string; avatarUrl: string | null; universityName: string | null };
  /** false khi hai người không còn là bạn bè: chỉ đọc lại tin cũ. */
  canMessage: boolean;
  /** Màn hẹp: nút quay lại danh sách cuộc trò chuyện. */
  backTo?: string;
  /** Mốc đọc của mình vừa được lưu: để trang cập nhật số tin chưa đọc. */
  onRead?: () => void;
}

/**
 * Khung chat 1-1. Dùng chung tải tin / realtime / gửi lạc quan với chat nhóm (useChannelMessages),
 * chỉ khác phần đầu (người nhận thay cho tên kênh) và không có thanh kênh bên trái.
 */
export function DirectChat({ channelId, partner, canMessage, backTo, onRead }: DirectChatProps) {
  const { user } = useAuth();
  const viewer = useMemo(() => (user ? { id: user.id, fullName: user.fullName, avatarUrl: null, role: null } : null), [user]);
  const chat = useChannelMessages(channelId, viewer);
  const typing = useTyping(channelId);
  const receipts = useReadReceipts({ channelId, items: chat.items, enabled: chat.load.status === 'ready', onRead });
  const lastMineId = chat.items.filter((m) => m.status === 'sent' && m.author.id === viewer?.id).at(-1)?.id ?? null;
  const isSeen = lastMineId !== null && receipts.readersOf(lastMineId).some((reader) => reader.id === partner.id);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [newCount, setNewCount] = useState(0);
  const streamRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const prepend = useRef<{ height: number; top: number } | null>(null);
  const lastId = useRef<string | null>(null);

  const scrollToBottom = useCallback(() => {
    const stream = streamRef.current;
    if (stream) stream.scrollTop = stream.scrollHeight;
    atBottom.current = true;
    setNewCount(0);
  }, []);

  // Giống ChatWorkspace: giữ vị trí khi chèn tin cũ; tin mới tự cuộn nếu đang ở đáy hoặc là tin mình gửi.
  useLayoutEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    if (prepend.current) {
      stream.scrollTop = stream.scrollHeight - prepend.current.height + prepend.current.top;
      prepend.current = null;
      return;
    }
    const last = chat.items[chat.items.length - 1];
    const lastKey = last ? last.id : null;
    if (lastKey === lastId.current) return;
    const isNewTail = lastId.current !== null;
    lastId.current = lastKey;
    if (!isNewTail || atBottom.current || last?.author.id === viewer?.id) scrollToBottom();
    else setNewCount((count) => count + 1);
  }, [chat.items, viewer?.id, scrollToBottom]);

  // Dòng "Đã xem" hiện ra làm luồng cao thêm: đang ở đáy thì giữ ở đáy
  useLayoutEffect(() => {
    const stream = streamRef.current;
    if (stream && isSeen && atBottom.current) stream.scrollTop = stream.scrollHeight;
  }, [isSeen, lastMineId]);

  useEffect(() => {
    lastId.current = null;
    atBottom.current = true;
    setNewCount(0);
    setReplyTo(null);
  }, [channelId]);

  const loadOlder = () => {
    const stream = streamRef.current;
    if (!stream || !chat.hasOlder || chat.isLoadingOlder) return;
    prepend.current = { height: stream.scrollHeight, top: stream.scrollTop };
    void chat.loadOlder().catch(() => {
      prepend.current = null;
    });
  };

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
    if (atBottom.current) setNewCount(0);
    if (el.scrollTop < NEAR_TOP) loadOlder();
  };

  return (
    <section className={`${styles.main} ${styles.direct}`} aria-label={`Trò chuyện với ${partner.fullName}`}>
      <header className={styles.topBar}>
        <div className={styles.topLeft}>
          {backTo && (
            <Link to={backTo} className={`${styles.iconBtn} ${styles.mobileOnly}`} aria-label="Quay lại danh sách tin nhắn">
              <ChevronLeft size={20} aria-hidden="true" />
            </Link>
          )}
          <Link to={`/users/${partner.id}`} className={styles.directPartner}>
            <Avatar name={partner.fullName} src={partner.avatarUrl} className={styles.directAvatar} />
            <span className={styles.directText}>
              <h1 className={styles.directName}>{partner.fullName}</h1>
              {partner.universityName && <span className={styles.directSub}>{partner.universityName}</span>}
            </span>
          </Link>
        </div>
      </header>

      {chat.connection === 'reconnecting' && (
        <div className={styles.connectionBanner} role="status">
          Đang kết nối lại…
        </div>
      )}

      <div className={styles.streamWrap}>
        <div className={styles.stream} ref={streamRef} onScroll={onScroll} aria-live="polite">
          {chat.load.status === 'loading' && (
            <div className={styles.loading} role="status" aria-label="Đang tải tin nhắn">
              <Skeleton height="64px" />
              <Skeleton height="64px" />
            </div>
          )}
          {chat.load.status === 'error' && (
            <ErrorState title="Không tải được tin nhắn" message={chat.load.message} onRetry={chat.retryLoad} />
          )}
          {chat.load.status === 'ready' && (
            <>
              {chat.hasOlder && (
                <button type="button" className={styles.loadOlder} onClick={loadOlder} disabled={chat.isLoadingOlder}>
                  {chat.isLoadingOlder ? 'Đang tải tin cũ…' : 'Tải tin cũ hơn'}
                </button>
              )}
              {!chat.hasOlder && (
                <div className={styles.directIntro}>
                  <Avatar name={partner.fullName} src={partner.avatarUrl} className={styles.directIntroAvatar} />
                  <p className={styles.directIntroName}>{partner.fullName}</p>
                  <p className={styles.directIntroText}>
                    {chat.items.length === 0
                      ? 'Hai bạn đã là bạn bè. Gửi lời chào để bắt đầu trò chuyện!'
                      : 'Đây là đầu cuộc trò chuyện của hai bạn.'}
                  </p>
                </div>
              )}
              {chat.items.map((message, index) => {
                const isMine = message.author.id === viewer?.id;
                return (
                  <Fragment key={message.clientId && message.status !== 'sent' ? message.clientId : message.id}>
                    <MessageItem
                      continued={continuesGroup(chat.items[index - 1], message)}
                      message={message}
                      kind="SPACE"
                      canReply={canMessage}
                      canEdit={canMessage && isMine}
                      canDelete={isMine}
                      onReply={setReplyTo}
                      onEdit={chat.edit}
                      onDelete={chat.remove}
                      onRetry={chat.retrySend}
                      onDiscard={chat.discard}
                    />
                    {isSeen && message.id === lastMineId && <SeenLabel />}
                  </Fragment>
                );
              })}
            </>
          )}
        </div>
        {newCount > 0 && (
          <button type="button" className={styles.newMessages} onClick={scrollToBottom}>
            {newCount} tin mới ↓
          </button>
        )}
      </div>

      {canMessage && <TypingIndicator typers={typing.typers} />}
      {canMessage ? (
        <ChatComposer
          kind="SPACE"
          channelName="direct"
          recipientName={partner.fullName}
          replyTo={replyTo}
          onCancelReply={() => setReplyTo(null)}
          onSend={chat.send}
          onInput={typing.onInput}
        />
      ) : (
        <div className={styles.readOnlyBar} role="note">
          Hai bạn không còn là bạn bè: chỉ xem lại được tin cũ. Kết bạn lại để tiếp tục nhắn tin.
        </div>
      )}
    </section>
  );
}
