import type { Typer } from '../hooks/useTyping';
import styles from './ChatWorkspace.module.css';

/** BR-F13-04 */
export function typingText(typers: Typer[]): string {
  if (typers.length === 0) return '';
  if (typers.length > 2) return `${typers.length} người đang gõ…`;
  return `${typers.map((t) => t.fullName).join(' và ')} đang gõ…`;
}

/** Dòng "An đang gõ…" ngay trên ô nhập. Luôn chiếm chỗ để khung chat không giật khi chữ hiện / ẩn. */
export function TypingIndicator({ typers }: { typers: Typer[] }) {
  return (
    <div className={styles.typing} aria-live="polite" data-testid="typing-indicator">
      {typers.length > 0 && (
        <>
          <span className={styles.typingDots} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className={styles.typingText}>{typingText(typers)}</span>
        </>
      )}
    </div>
  );
}
