import { useEffect, useId, useRef, type ReactNode } from 'react';
import { IconX } from './Icon';
import styles from './Modal.module.css';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Đang xử lý: không cho đóng bằng Esc / nút đóng. */
  isBusy?: boolean;
  size?: 'sm' | 'md';
}

/** Hộp thoại chung dùng <dialog> native: khóa nền, giữ focus bên trong, Esc để đóng, trả focus khi đóng. */
export function Modal({ title, onClose, children, isBusy = false, size = 'md' }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = ref.current;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={`${styles.dialog} ${styles[size]}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!isBusy) onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current && !isBusy) onClose(); // bấm ra nền tối
      }}
    >
      <div className={styles.panel}>
        <header className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <button type="button" className={styles.close} onClick={onClose} disabled={isBusy} aria-label="Đóng">
            <IconX size={20} />
          </button>
        </header>
        <div className={styles.body}>{children}</div>
      </div>
    </dialog>
  );
}
