import type { ComponentProps, ReactNode } from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './shadcn/tooltip';

interface IconActionButtonProps extends Omit<ComponentProps<'button'>, 'children'> {
  /** Tên nút: hiện ở tooltip. */
  label: string;
  /** Tên cho trình đọc màn hình khi cần rõ hơn tooltip (vd. "Sửa bình luận của An"). Mặc định = label. */
  accessibleName?: string;
  /** Icon, nên có aria-hidden. */
  children: ReactNode;
}

/** Nút chỉ có icon (kiểu Zalo), tên nút hiện ở tooltip khi rê chuột hoặc focus. */
export function IconActionButton({ label, accessibleName, type = 'button', children, ...props }: IconActionButtonProps) {
  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button type={type} aria-label={accessibleName ?? label} {...props}>
            {children}
          </button>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={4}>
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
