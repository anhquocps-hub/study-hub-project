import { useState } from 'react';
import { ReportDialog, reportTitle, type ReportTarget } from './ReportDialog';
import styles from './Report.module.css';

interface ReportButtonProps {
  target: ReportTarget;
  /** Lớp CSS của nơi gắn nút, để nút khớp kiểu với các nút cạnh nó. Mặc định là nút chữ nhỏ. */
  className?: string;
  label?: string;
}

/** Nút "Báo cáo" mở ReportDialog. Nơi gắn tự ẩn nút với nội dung của chính mình (BR-F12-02). */
export function ReportButton({ target, className, label = 'Báo cáo' }: ReportButtonProps) {
  const [open, setOpen] = useState(false);
  const name = label === 'Báo cáo' ? reportTitle(target) : undefined;
  return (
    <>
      <button type="button" className={className ?? styles.trigger} aria-label={name} onClick={() => setOpen(true)}>
        {label}
      </button>
      {open && <ReportDialog target={target} onClose={() => setOpen(false)} />}
    </>
  );
}
