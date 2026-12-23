import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

interface StatePanelProps {
  icon: ReactNode;
  title: string;
  message?: ReactNode;
  actions?: ReactNode;
  tone?: 'neutral' | 'danger';
  role?: 'alert' | 'status';
  /** Bỏ viền và nền thẻ khi đặt trong một thẻ khác. */
  bare?: boolean;
  /** Cấp tiêu đề, mặc định h2. */
  headingLevel?: 'h2' | 'h3';
  className?: string;
}

/** Khung chung của trạng thái rỗng và lỗi (design.md §7.5): icon, tiêu đề, lời giải thích, hành động. */
export function StatePanel({
  icon,
  title,
  message,
  actions,
  tone = 'neutral',
  role,
  bare = false,
  headingLevel: Heading = 'h2',
  className,
}: StatePanelProps) {
  return (
    <div
      role={role}
      className={cn(
        'tw:grid tw:justify-items-center tw:gap-3 tw:px-6 tw:py-12 tw:text-center',
        !bare && 'tw:rounded-lg tw:border tw:border-border tw:bg-card',
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'tw:grid tw:size-12 tw:place-items-center tw:rounded-full tw:bg-muted',
          tone === 'danger' ? 'tw:text-destructive-text' : 'tw:text-muted-foreground',
        )}
      >
        {icon}
      </span>
      <Heading className="tw:text-lg tw:leading-[26px] tw:font-semibold tw:tracking-[-0.01em]">{title}</Heading>
      {message && <p className="tw:max-w-[420px] tw:text-muted-foreground">{message}</p>}
      {actions && <div className="tw:mt-2 tw:flex tw:flex-wrap tw:justify-center tw:gap-3">{actions}</div>}
    </div>
  );
}
