import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

interface CardProps {
  title: string;
  /** Icon trang trí trước tiêu đề. */
  icon?: ReactNode;
  /** Nội dung nhỏ bên phải tiêu đề, ví dụ số lượng. */
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** Thẻ nội dung có tiêu đề (header → content), dùng cho các khối trong trang. Kiểu theo Card của shadcn/ui. */
export function Card({ title, icon, aside, children, className }: CardProps) {
  return (
    <section
      data-slot="card"
      className={cn(
        'tw:grid tw:min-w-0 tw:content-start tw:gap-4 tw:rounded-lg tw:border tw:border-border tw:bg-card tw:p-5 tw:text-card-foreground',
        className,
      )}
    >
      <header className="tw:flex tw:items-center tw:justify-between tw:gap-3">
        <h2 className="tw:flex tw:items-center tw:gap-2 tw:text-base tw:leading-6 tw:font-semibold">
          {icon && <span className="tw:flex tw:text-primary">{icon}</span>}
          {title}
        </h2>
        {aside && <div className="tw:text-xs tw:tabular-nums tw:text-muted-foreground">{aside}</div>}
      </header>
      {children}
    </section>
  );
}
