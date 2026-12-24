import { useState, type ReactNode } from 'react';
import { IconActionButton } from '../../../shared/ui';
import { ReportDialog, reportTitle, type ReportTarget } from './ReportDialog';
import styles from './Report.module.css';

interface ReportButtonProps {
  target: ReportTarget;
  /** Lớp CSS của nơi gắn nút, để nút khớp kiểu với các nút cạnh nó. Mặc định là nút chữ nhỏ. */
  className?: string;
  label?: string;
  /** Có icon: nút chỉ hiện icon, chữ nằm ở tooltip. */
  icon?: ReactNode;
}

/** Nút "Báo cáo" mở ReportDialog. Nơi gắn tự ẩn nút với nội dung của chính mình (BR-F12-02). */
export function ReportButton({ target, className, label = 'Báo cáo', icon }: ReportButtonProps) {
  const [open, setOpen] = useState(false);
  const name = label === 'Báo cáo' ? reportTitle(target) : undefined;
  return (
    <>
      {icon ? (
        <IconActionButton label={label} accessibleName={name} className={className ?? styles.trigger} onClick={() => setOpen(true)}>
          {icon}
        </IconActionButton>
      ) : (
        <button type="button" className={className ?? styles.trigger} aria-label={name} onClick={() => setOpen(true)}>
          {label}
        </button>
      )}
      {open && <ReportDialog target={target} onClose={() => setOpen(false)} />}
    </>
  );
}
