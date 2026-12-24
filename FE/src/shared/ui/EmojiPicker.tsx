import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import styles from './EmojiPicker.module.css';

/** Bộ emoji hay dùng khi học nhóm; gõ emoji từ bàn phím (Win + .) vẫn dùng được bình thường. */
export const COMMON_EMOJIS = [
  '😀', '😂', '🥹', '😊', '😍', '🤩', '😎', '🤔',
  '😅', '😭', '😴', '🤯', '🥳', '😤', '🙏', '👏',
  '👍', '👎', '👋', '💪', '🤝', '✌️', '🫡', '👀',
  '❤️', '🔥', '✨', '⭐', '🎉', '💯', '✅', '❌',
  '📚', '📝', '💻', '🧠', '⏰', '📌', '🚀', '💡',
] as const;

interface EmojiPickerProps {
  onPick: (emoji: string) => void;
  /** Nội dung nút mở (thường là icon). */
  trigger: ReactNode;
  triggerClassName?: string;
  label?: string;
}

/** Nút mở bảng emoji nhỏ. Esc hoặc bấm ra ngoài để đóng; chọn xong vẫn mở để chèn nhiều emoji. */
export function EmojiPicker({ onPick, trigger, triggerClassName, label = 'Chèn emoji' }: EmojiPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    // Esc ở bất cứ đâu (kể cả ô nội dung vừa nhận lại focus): chỉ đóng bảng, không đóng hộp thoại chứa nó.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        type="button"
        className={triggerClassName}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        {trigger}
      </button>
      {open && (
        <div id={panelId} className={styles.panel} role="group" aria-label="Chọn emoji" data-escape-captures="">
          {COMMON_EMOJIS.map((emoji) => (
            <button key={emoji} type="button" className={styles.emoji} onClick={() => onPick(emoji)} aria-label={`Chèn ${emoji}`}>
              {emoji}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
