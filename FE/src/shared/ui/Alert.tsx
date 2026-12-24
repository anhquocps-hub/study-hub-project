import type { ReactNode } from 'react';
import { IconAlertCircle } from './Icon';

/**
 * Thông báo lỗi chung của cả form (không thuộc ô nào), kiểu Alert "destructive" của shadcn/ui.
 * role="alert": trình đọc màn hình đọc ngay khi xuất hiện.
 */
export function Alert({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      data-slot="alert"
      className="tw:flex tw:items-start tw:gap-2 tw:rounded-md tw:border tw:border-destructive/60 tw:bg-destructive-dim tw:p-3 tw:text-sm tw:text-foreground tw:[&>svg]:flex-none tw:[&>svg]:text-destructive-text"
    >
      <IconAlertCircle />
      <div>{children}</div>
    </div>
  );
}
