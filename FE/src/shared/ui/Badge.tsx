import { cva } from 'class-variance-authority';
import type { ReactNode } from 'react';

const badgeVariants = cva(
  'tw:inline-flex tw:items-center tw:gap-1 tw:rounded-sm tw:px-2 tw:py-0.5 tw:text-xs tw:leading-4 tw:font-semibold tw:whitespace-nowrap',
  {
    variants: {
      variant: {
        accent: 'tw:bg-primary-dim tw:text-accent-text',
        neutral: 'tw:bg-muted tw:text-muted-foreground',
        success: 'tw:bg-success-dim tw:text-success',
        info: 'tw:bg-info-dim tw:text-info-text',
        warning: 'tw:bg-warning-dim tw:text-warning',
        danger: 'tw:bg-destructive-dim tw:text-destructive-text',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
);

interface BadgeProps {
  variant?: 'accent' | 'neutral' | 'success' | 'info' | 'warning' | 'danger';
  children: ReactNode;
}

/** Nhãn ngắn cho trạng thái hoặc metadata (shadcn/ui); luôn có chữ, không chỉ dựa vào màu. */
export function Badge({ variant = 'neutral', children }: BadgeProps) {
  return (
    <span data-slot="badge" className={badgeVariants({ variant })}>
      {children}
    </span>
  );
}
