import type { ReactNode } from 'react';
import { Button } from './Button';
import { IconAlertCircle } from './Icon';
import { StatePanel } from './StatePanel';

interface ErrorStateProps {
  title: string;
  message: string;
  /** Có thì hiện nút "Thử lại". */
  onRetry?: () => void;
  /** Hành động khác, ví dụ liên kết về trang chủ. */
  action?: ReactNode;
  icon?: ReactNode;
}

/** Trạng thái lỗi: nói rõ chuyện gì xảy ra và cho người dùng cách đi tiếp. */
export function ErrorState({ title, message, onRetry, action, icon }: ErrorStateProps) {
  return (
    <StatePanel
      role="alert"
      tone="danger"
      icon={icon ?? <IconAlertCircle size={24} />}
      title={title}
      message={message}
      actions={
        (onRetry || action) && (
          <>
            {onRetry && (
              <Button variant="secondary" onClick={onRetry}>
                Thử lại
              </Button>
            )}
            {action}
          </>
        )
      }
    />
  );
}
