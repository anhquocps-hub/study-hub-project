import { useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import iconAttach from '../../../assets/figma/chat-attach.svg';
import iconEmoji from '../../../assets/figma/chat-emoji.svg';
import iconSend from '../../../assets/figma/chat-send.svg';
import { EmojiPicker } from '../../../shared/ui';
import { useAttachmentUploads, useMentionAutocomplete, type MentionCandidate, type UploadLimits } from '../../posts';
import type { ChatMessage } from '../hooks/useChat';
import { MESSAGE_MAX_ATTACHMENTS, MESSAGE_MAX_LENGTH, type Attachment, type ChatRoom } from '../model/chat-schemas';
import { plainExcerpt } from './MessageItem';
import styles from './ChatWorkspace.module.css';

/** BR-F09-06: tối đa 5 tệp mỗi tin, cùng loại và dung lượng như bài viết (BR-F04-04). */
const CHAT_LIMITS: UploadLimits = {
  IMAGE: { max: MESSAGE_MAX_ATTACHMENTS, maxBytes: 5 * 1024 * 1024 },
  FILE: { max: MESSAGE_MAX_ATTACHMENTS, maxBytes: 10 * 1024 * 1024 },
  maxTotal: MESSAGE_MAX_ATTACHMENTS,
};
const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,.pdf,.docx,.pptx,.xlsx,.zip';

interface ChatComposerProps {
  kind: ChatRoom['kind'];
  channelName: string;
  /** Nhắn tin riêng: "Nhắn cho <tên>" thay cho "#kênh". */
  recipientName?: string;
  replyTo: ChatMessage | null;
  onCancelReply: () => void;
  /** Gửi lạc quan: không chờ server, tin hiện ngay trong kênh. */
  onSend: (content: string, attachments: Attachment[], replyTo: ChatMessage | null, mentionIds: string[]) => void;
  /** Gõ @ để nhắc tên: nguồn gợi ý (thành viên nhóm). Bỏ trống = không có nhắc tên (tin nhắn riêng). */
  mentionSearch?: (query: string, signal: AbortSignal) => Promise<MentionCandidate[]>;
  /** Nội dung ô nhập vừa đổi (F13: báo đang gõ). Chuỗi trống = đã xóa hết hoặc đã gửi. */
  onInput?: (text: string) => void;
}

const NO_MENTIONS = async () => [];

export function ChatComposer({ kind, channelName, recipientName, replyTo, onCancelReply, onSend, mentionSearch, onInput }: ChatComposerProps) {
  const [value, setValue] = useState('');
  const [mentions, setMentions] = useState<{ id: string; fullName: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploads = useAttachmentUploads([], CHAT_LIMITS);
  const mention = useMentionAutocomplete({
    textareaRef,
    search: mentionSearch ?? NO_MENTIONS,
    label: 'Gợi ý thành viên để nhắc tên',
    onPick: (person, range) => {
      const text = `@${person.fullName} `;
      onInput?.(text);
      setValue((current) => current.slice(0, range.start) + text + current.slice(range.end));
      setMentions((list) => (list.some((m) => m.id === person.id) ? list : [...list, { id: person.id, fullName: person.fullName }]));
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        el?.focus();
        el?.setSelectionRange(range.start + text.length, range.start + text.length);
      });
    },
  });

  // Ô nhập cao đúng 1 dòng (chữ nằm giữa), gõ nhiều dòng thì giãn ra tới max-height trong CSS
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  useLayoutEffect(() => {
    if (replyTo) textareaRef.current?.focus();
  }, [replyTo]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const content = value.trim();
    const attachments = uploads.items.flatMap((item) => (item.attachment ? [item.attachment] : []));
    if (uploads.isUploading) return setError('Đợi tệp tải lên xong rồi gửi nhé.');
    if (uploads.hasErrors) return setError('Có tệp tải lên lỗi, hãy bỏ tệp đó rồi gửi lại.');
    if (!content && attachments.length === 0) return setError('Tin nhắn không được để trống.');
    if (content.length > MESSAGE_MAX_LENGTH) return setError(`Tin nhắn tối đa ${MESSAGE_MAX_LENGTH} ký tự.`);
    setError(null);
    // Chỉ giữ người mà "@Tên" vẫn còn trong nội dung (có thể đã xóa chữ sau khi chọn)
    onSend(content, attachments, replyTo, mentions.filter((m) => content.includes(`@${m.fullName}`)).map((m) => m.id));
    setValue('');
    onInput?.('');
    setMentions([]);
    uploads.clear();
    onCancelReply();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    mention.onKeyDown(event);
    if (event.defaultPrevented) return; // phím đã dùng để chọn gợi ý nhắc tên
    if (event.key === 'Escape' && replyTo) onCancelReply();
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      submit();
    }
  };

  const pickFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    const images = files.filter((file) => file.type.startsWith('image/'));
    const others = files.filter((file) => !file.type.startsWith('image/'));
    if (images.length) uploads.addFiles('IMAGE', images);
    if (others.length) uploads.addFiles('FILE', others);
  };

  const insertEmoji = (emoji: string) => {
    const el = textareaRef.current;
    const start = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? value.length;
    setValue(value.slice(0, start) + emoji + value.slice(end));
    onInput?.(emoji);
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  const target = recipientName ?? `#${channelName}`;
  const placeholder = recipientName
    ? `Nhắn cho ${recipientName} (hỗ trợ **đậm**, *nghiêng*, \`code\`)`
    : `Nhập tin nhắn vào #${channelName} (hỗ trợ **đậm**, *nghiêng*, \`code\`)`;

  return (
    <form className={styles.composerArea} onSubmit={submit}>
      {replyTo && (
        <div className={styles.replyBar}>
          <span>
            Đang trả lời <strong>{replyTo.author.fullName}</strong>: {replyTo.isDeleted ? 'Tin nhắn đã bị xóa' : plainExcerpt(replyTo.content).slice(0, 80)}
          </span>
          <button type="button" className={styles.linkBtn} onClick={onCancelReply} aria-label="Hủy trả lời">
            Hủy
          </button>
        </div>
      )}
      <div className={styles.composer}>
        {uploads.items.length > 0 && (
          <ul className={styles.uploadList} aria-label="Tệp đính kèm">
            {uploads.items.map((item) => (
              <li key={item.key} className={item.status === 'error' ? `${styles.uploadChip} ${styles.uploadError}` : styles.uploadChip}>
                {item.previewUrl && <img src={item.previewUrl} alt="" />}
                <span className={styles.uploadName}>{item.fileName}</span>
                <span className={styles.uploadStatus}>
                  {item.status === 'uploading' ? 'Đang tải…' : item.status === 'error' ? item.error : ''}
                </span>
                <button type="button" onClick={() => uploads.remove(item.key)} aria-label={`Bỏ ${item.fileName}`}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className={styles.mentionAnchor}>
          <textarea
            ref={textareaRef}
            className={styles.textarea}
            value={value}
            {...(mentionSearch ? mention.inputProps : {})}
            onChange={(event) => {
              setValue(event.target.value);
              onInput?.(event.target.value);
              if (mentionSearch) mention.update();
            }}
            onSelect={mentionSearch ? mention.update : undefined}
            onBlur={mention.close}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            aria-label={recipientName ? `Tin nhắn gửi ${target}` : `Tin nhắn gửi vào ${target}`}
            rows={1}
          />
          {mentionSearch && mention.menu}
        </div>
        <div className={styles.toolbar}>
          <div className={styles.tools}>
            <input ref={fileRef} type="file" multiple accept={ACCEPT} hidden onChange={pickFiles} data-testid="chat-file-input" />
            <button
              type="button"
              className={styles.tool}
              aria-label="Đính kèm tệp"
              title="Đính kèm ảnh hoặc tệp (tối đa 5)"
              onClick={() => fileRef.current?.click()}
            >
              <img src={iconAttach} alt="" />
            </button>
            <EmojiPicker onPick={insertEmoji} trigger={<img src={iconEmoji} alt="" />} triggerClassName={styles.tool} />
            {kind === 'COMMUNITY' && <span className={styles.toolDivider} aria-hidden="true" />}
            {kind === 'COMMUNITY' && <span className={styles.hint}>Nhấn Enter để gửi</span>}
          </div>
          <div className={styles.sendWrap}>
            {kind === 'SPACE' && <span className={styles.hint}>Enter để gửi, Shift+Enter xuống dòng</span>}
            <button type="submit" className={styles.send}>
              Gửi
              <img src={iconSend} alt="" />
            </button>
          </div>
        </div>
      </div>
      {(error ?? uploads.notice) && (
        <p className={styles.error} role="alert">
          {error ?? uploads.notice}
        </p>
      )}
    </form>
  );
}
