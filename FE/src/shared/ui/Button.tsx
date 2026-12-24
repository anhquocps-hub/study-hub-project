import { Loader2 } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from './button-variants';

interface ButtonProps extends ComponentProps<'button'> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'md' | 'lg';
  fullWidth?: boolean;
  /** Đang chờ xử lý: khóa nút, hiện vòng quay và loadingText (nếu có). */
  isLoading?: boolean;
  loadingText?: string;
  /** Icon sau chữ, ví dụ mũi tên ở nút "Đăng nhập". */
  trailingIcon?: ReactNode;
}

/** Nút bấm chung (shadcn/ui). className từ CSS Module của feature luôn thắng class mặc định. */
export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  isLoading = false,
  loadingText,
  trailingIcon,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      data-slot="button"
      className={cn(buttonVariants({ variant, size, fullWidth }), className)}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? (
        <>
          <Loader2 className="tw:size-4 tw:animate-spin tw:motion-reduce:animate-none" aria-hidden="true" />
          {loadingText ?? children}
        </>
      ) : (
        <>
          {children}
          {trailingIcon}
        </>
      )}
    </button>
  );
}
