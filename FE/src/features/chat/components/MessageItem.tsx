import { Pin } from 'lucide-react';
import { useState } from 'react';
import iconDownload from '../../../assets/figma/com-download.svg';
import { fileUrl, getErrorMessage } from '../../../services/http-client';
import { Avatar, ConfirmDialog } from '../../../shared/ui';
import type { ChatMessage } from '../hooks/useChat';
import { MESSAGE_MAX_LENGTH, ROLE_LABELS, type Attachment, type ChatRoom } from '../model/chat-schemas';
import { renderMarkdown } from '../utils/markdown';
import styles from './ChatWorkspace.module.css';

export function formatTime(iso: string, kind: ChatRoom['kind']) {
  return new Date(iso).toLocaleTimeString(kind === 'COMMUNITY' ? 'en-US' : 'vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: kind === 'COMMUNITY',
  });
}

/** Trích đoạn hiển thị dạng chữ trơn: bỏ ký hiệu Markdown. */
export const plainExcerpt = (text: string) => text.replace(/```|[*_~`]/g, '').replace(/\s+/g, ' ').trim();

const ROLE_TONE = { OWNER: 'accent', MODERATOR: 'purple', MEMBER: 'muted' } as const;

function formatSize(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function AttachmentView({ attachment }: { attachment: Attachment }) {
  const href = fileUrl(attachment.url);
  if (attachment.kind === 'IMAGE')
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={styles.msgImage} aria-label={`Xem ảnh ${attachment.fileName}`}>
        <img src={href} alt={attachment.fileName} loading="lazy" />
      </a>
    );
  const ext = attachment.fileName.split('.').pop()?.toUpperCase() ?? 'FILE';
  return (
    <div className={styles.fileCard}>
      <span className={styles.fileExt}>{ext}</span>
      <span className={styles.fileBody}>
        <span className={styles.fileName}>{attachment.fileName}</span>
        <span className={styles.fileMeta}>{formatSize(attachment.size)}</span>
      </span>
      <a href={href} download={attachment.fileName} className={styles.fileDownload} aria-label={`Tải ${attachment.fileName}`}>
        <img src={iconDownload} alt="" />
      </a>
    </div>
  );
}

interface MessageItemProps {
  message: ChatMessage;
  kind: ChatRoom['kind'];
  canEdit: boolean;
  canDelete: boolean;
  canReply: boolean;
  onReply: (message: ChatMessage) => void;
  onEdit: (messageId: string, content: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
  onRetry: (clientId: string) => void;
  onDiscard: (clientId: string) => void;
  /** Tin nối tiếp tin trước của cùng người gửi: ẩn avatar và dòng tên, giờ gửi hiện ở lề khi rê chuột. */
  continued?: boolean;
  /** Owner / Moderator: ghim / bỏ ghim tin. Không truyền = không có nút ghim (vd. tin nhắn riêng). */
  onTogglePin?: (message: ChatMessage) => Promise<void>;
  /** Kênh đã đủ 3 tin ghim: ẩn nút "Ghim" (vẫn bỏ ghim được). */
  pinFull?: boolean;
  /** Vừa bấm "Xem" ở thanh tin ghim: nháy nền để mắt tìm thấy tin. */
  flash?: boolean;
}

/** Id phần tử của một tin trong luồng tin: thanh tin ghim dùng để cuộn tới. */
export const messageDomId = (messageId: string) => `message-${messageId}`;

/** Hai tin liên tiếp được gộp khi cùng người gửi, cách nhau ≤ 5 phút và tin sau không phải là trả lời. */
export const GROUP_WINDOW_MS = 5 * 60_000;
export function continuesGroup(previous: ChatMessage | undefined, message: ChatMessage) {
  if (!previous || previous.author.id !== message.author.id || message.replyTo) return false;
  const gap = new Date(message.createdAt).getTime() - new Date(previous.createdAt).getTime();
  return gap >= 0 && gap <= GROUP_WINDOW_MS;
}

export function MessageItem({
  message,
  kind,
  canEdit,
  canDelete,
  canReply,
  onReply,
  onEdit,
  onDelete,
  onRetry,
  onDiscard,
  continued = false,
  onTogglePin,
  pinFull = false,
  flash = false,
}: MessageItemProps) {
  const [editing, setEditing] = useState<{ value: string; busy: boolean; error: string | null } | null>(null);
  const [confirm, setConfirm] = useState<{ busy: boolean; error: string | null } | null>(null);
  const [pinning, setPinning] = useState(false);
  const { author } = message;
  const isSent = message.status === 'sent';
  const isPinned = message.pinnedAt !== null && !message.isDeleted;
  const canTogglePin = onTogglePin !== undefined && (isPinned || !pinFull);
  const showActions = isSent && !message.isDeleted && !editing && (canReply || canEdit || canDelete || canTogglePin);

  const togglePin = async () => {
    if (!onTogglePin || pinning) return;
    setPinning(true);
    try {
      await onTogglePin(message);
    } finally {
      setPinning(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    const value = editing.value.trim();
    if (!value && message.attachments.length === 0) {
      setEditing({ ...editing, error: 'Nội dung không được để trống.' });
      return;
    }
    setEditing({ ...editing, busy: true, error: null });
    try {
      await onEdit(message.id, value);
      setEditing(null);
    } catch (error) {
      setEditing({ ...editing, busy: false, error: getErrorMessage(error) });
    }
  };

  const confirmDelete = async () => {
    setConfirm({ busy: true, error: null });
    try {
      await onDelete(message.id);
      setConfirm(null);
    } catch (error) {
      setConfirm({ busy: false, error: getErrorMessage(error) });
    }
  };

  return (
    <article
      id={isSent ? messageDomId(message.id) : undefined}
      tabIndex={-1}
      className={`${styles.message} ${continued ? styles.msgContinued : ''} ${message.status !== 'sent' ? styles.msgPending : ''} ${flash ? styles.msgFlash : ''} ${isPinned ? styles.msgPinned : ''}`}
      aria-label={`Tin nhắn của ${author.fullName}${isPinned ? ' (đã ghim)' : ''}`}
    >
      {continued ? (
        <time className={styles.gutterTime} dateTime={message.createdAt}>
          {formatTime(message.createdAt, kind)}
        </time>
      ) : (
        <Avatar name={author.fullName} src={author.avatarUrl} className={styles.msgAvatar} />
      )}
      <div className={styles.msgMain}>
        {continued && message.isEdited && !message.isDeleted && <span className={styles.edited}>(đã chỉnh sửa)</span>}
        <p className={continued ? `${styles.msgHead} ${styles.srOnly}` : styles.msgHead}>
          <strong className={styles.msgName}>{author.fullName}</strong>
          {message.authorRole && message.authorRole !== 'MEMBER' && (
            <span className={`${styles.badge} ${styles.role} ${styles[ROLE_TONE[message.authorRole]]}`}>
              {ROLE_LABELS[message.authorRole]}
            </span>
          )}
          <time className={styles.time} dateTime={message.createdAt}>
            {formatTime(message.createdAt, kind)}
          </time>
          {message.isEdited && !message.isDeleted && <span className={styles.edited}>(đã chỉnh sửa)</span>}
        </p>

        {isPinned && (
          <p className={styles.pinMark}>
            <Pin size={12} aria-hidden="true" />
            Đã ghim
          </p>
        )}

        {message.replyTo && (
          <p className={styles.replyQuote}>
            <strong>{message.replyTo.authorName}</strong>{' '}
            {message.replyTo.isDeleted ? <em>Tin nhắn đã bị xóa</em> : plainExcerpt(message.replyTo.excerpt)}
          </p>
        )}

        {message.isDeleted ? (
          <p className={`${styles.msgText} ${styles.deleted}`}>Tin nhắn đã bị xóa</p>
        ) : editing ? (
          <div className={styles.editBox}>
            <textarea
              className={styles.editInput}
              value={editing.value}
              maxLength={MESSAGE_MAX_LENGTH}
              aria-label="Sửa tin nhắn"
              autoFocus
              onChange={(event) => setEditing({ ...editing, value: event.target.value })}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setEditing(null);
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void saveEdit();
                }
              }}
            />
            <div className={styles.editActions}>
              <button type="button" className={styles.linkBtn} onClick={() => setEditing(null)} disabled={editing.busy}>
                Hủy
              </button>
              <button type="button" className={styles.saveBtn} onClick={() => void saveEdit()} disabled={editing.busy}>
                Lưu
              </button>
            </div>
            {editing.error && (
              <p className={styles.error} role="alert">
                {editing.error}
              </p>
            )}
          </div>
        ) : (
          <>
            {message.content && (
              <div className={`${styles.msgText} ${styles.bubble} ${styles.markdown}`}>
                {renderMarkdown(message.content, styles.pre)}
              </div>
            )}
            {message.attachments.length > 0 && (
              <div className={styles.msgAttachments}>
                {message.attachments.map((attachment) => (
                  <AttachmentView key={attachment.id} attachment={attachment} />
                ))}
              </div>
            )}
          </>
        )}

        {message.status === 'sending' && <p className={styles.sendState}>Đang gửi…</p>}
        {message.status === 'failed' && message.clientId && (
          <p className={`${styles.sendState} ${styles.sendFailed}`} role="alert">
            Gửi thất bại{message.error ? `: ${message.error}` : ''} —{' '}
            <button type="button" className={styles.linkBtn} onClick={() => onRetry(message.clientId!)}>
              Thử lại
            </button>{' '}
            <button type="button" className={styles.linkBtn} onClick={() => onDiscard(message.clientId!)}>
              Bỏ
            </button>
          </p>
        )}
      </div>

      {showActions && (
        <div className={styles.msgActions} role="group" aria-label="Thao tác với tin nhắn">
          {canReply && (
            <button type="button" onClick={() => onReply(message)}>
              Trả lời
            </button>
          )}
          {canTogglePin && (
            <button type="button" onClick={() => void togglePin()} disabled={pinning}>
              {isPinned ? 'Bỏ ghim' : 'Ghim'}
            </button>
          )}
          {canEdit && (
            <button type="button" onClick={() => setEditing({ value: message.content, busy: false, error: null })}>
              Sửa
            </button>
          )}
          {canDelete && (
            <button type="button" className={styles.dangerText} onClick={() => setConfirm({ busy: false, error: null })}>
              Xóa
            </button>
          )}
        </div>
      )}

      {confirm && (
        <ConfirmDialog
          title="Xóa tin nhắn?"
          message="Mọi người trong kênh sẽ thấy “Tin nhắn đã bị xóa” thay cho nội dung."
          confirmLabel="Xóa"
          isBusy={confirm.busy}
          error={confirm.error}
          onConfirm={() => void confirmDelete()}
          onCancel={() => setConfirm(null)}
        />
      )}
    </article>
  );
}
