import type { ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { cn } from '@/shared/lib/utils';
import { buttonVariants } from './button-variants';

interface ButtonLinkProps extends LinkProps {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'md' | 'lg';
  leadingIcon?: ReactNode;
}

/** Liên kết chuyển trang trông như nút (ví dụ "Chỉnh sửa hồ sơ"); dùng <a> thật để mở được tab mới. */
export function ButtonLink({ variant = 'primary', size = 'md', leadingIcon, className, children, ...props }: ButtonLinkProps) {
  return (
    <Link className={cn(buttonVariants({ variant, size }), className as string | undefined)} {...props}>
      {leadingIcon}
      {children}
    </Link>
  );
}
