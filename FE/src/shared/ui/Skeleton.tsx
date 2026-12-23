import { cn } from '@/shared/lib/utils';

interface SkeletonProps {
  /** Mặc định rộng 100%, cao 16px; có thể đặt kích thước qua className thay vì width/height. */
  width?: string;
  height?: string;
  className?: string;
}

/** Khối xám nhấp nháy giữ chỗ trong lúc tải danh sách/thẻ (Skeleton của shadcn/ui). Chỉ để trang trí. */
export function Skeleton({ width, height, className }: SkeletonProps) {
  return (
    <span
      data-slot="skeleton"
      className={cn(
        'tw:block tw:h-4 tw:w-full tw:rounded-md tw:bg-muted tw:animate-pulse tw:motion-reduce:animate-none',
        className,
      )}
      style={width || height ? { width, height } : undefined}
      aria-hidden="true"
    />
  );
}
