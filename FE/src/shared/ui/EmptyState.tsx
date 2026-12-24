import type { ReactNode } from 'react';
import { IconSearch } from './Icon';
import { StatePanel } from './StatePanel';

interface EmptyStateProps {
  title: string;
  /** Giải thích vì sao trống và người dùng nên làm gì tiếp. */
  message?: ReactNode;
  /** Hành động gợi ý, ví dụ nút "Tạo bài viết" hoặc "Xóa bộ lọc". */
  action?: ReactNode;
  icon?: ReactNode;
  /** Bỏ viền và nền khi đặt bên trong một thẻ khác. */
  bare?: boolean;
  headingLevel?: 'h2' | 'h3';
  className?: string;
}

/** Trạng thái rỗng dùng chung: danh sách chưa có gì, tìm không thấy kết quả… */
export function EmptyState({ title, message, action, icon, bare, headingLevel, className }: EmptyStateProps) {
  return (
    <StatePanel
      role="status"
      icon={icon ?? <IconSearch size={24} />}
      title={title}
      message={message}
      actions={action}
      bare={bare}
      headingLevel={headingLevel}
      className={className}
    />
  );
}
