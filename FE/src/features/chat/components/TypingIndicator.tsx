import styles from './ChatWorkspace.module.css';

/** BR-F13-04 */
export function typingText(names: string[]) {
  if (names.length === 0) return '';
  if (names.length === 1) return `${names[0]} đang gõ…`;
  if (names.length === 2) return `${names[0]} và ${names[1]} đang gõ…`;
  return `${names.length} người đang gõ…`;
}

/** Dòng "đang gõ" ngay trên ô nhập. Luôn chiếm chỗ (kể cả khi trống) để khung chat không giật. */
export function TypingIndicator({ names }: { names: string[] }) {
  return (
    <div className={styles.typingRow}>
      {names.length > 0 && (
        <span className={styles.typingDots} aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
      <span className={styles.typingText} aria-live="polite" data-testid="typing">
        {typingText(names)}
      </span>
    </div>
  );
}
