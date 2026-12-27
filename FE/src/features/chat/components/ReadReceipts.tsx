import styles from './ChatWorkspace.module.css';

/** Tin nhắn riêng: "Đã xem" dưới tin cuối của mình. */
export function SeenLabel() {
  return <p className={styles.seen}>Đã xem</p>;
}
