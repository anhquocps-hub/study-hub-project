import { cva } from 'class-variance-authority';
import { useState } from 'react';
import { fileUrl } from '@/services/http-client';
import { cn } from '@/shared/lib/utils';

interface AvatarProps {
  name: string;
  src?: string | null;
  size?: 'md' | 'lg';
  /** Ghi đè kích thước khi cần khác hai cỡ chuẩn (ví dụ avatar trong chat). Avatar người luôn tròn. */
  className?: string;
  /** Ảnh chỉ để trang trí, khi tên người đã đứng ngay cạnh (ví dụ trong một liên kết có tên): ẩn khỏi trình đọc màn hình. */
  decorative?: boolean;
}

const avatarVariants = cva(
  'tw:grid tw:flex-none tw:place-items-center tw:overflow-hidden tw:rounded-full! tw:bg-accent tw:object-cover tw:font-semibold tw:text-accent-text tw:select-none',
  {
    variants: {
      size: {
        md: 'tw:size-12 tw:text-base',
        lg: 'tw:size-24 tw:border-3 tw:border-primary tw:text-[32px] tw:shadow-card tw:md:size-30 tw:md:text-[40px]',
      },
    },
  },
);

/** Lấy chữ cái đầu của tên đầu và tên cuối: "Nguyễn Minh Tuấn" → "NT". */
function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  const first = words[0].charAt(0);
  const last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
  return (first + last).toUpperCase();
}

/**
 * Ảnh đại diện; chưa có ảnh thì hiện chữ cái đầu của tên. Kiểu theo Avatar của shadcn/ui nhưng không dùng
 * AvatarPrimitive của Radix: Radix chỉ gắn <img> sau khi ảnh tải xong, làm ảnh nháy chữ cái trước.
 */
export function Avatar({ name, src, size = 'md', className, decorative = false }: AvatarProps) {
  const classes = cn(avatarVariants({ size }), className);
  const label = `Ảnh đại diện của ${name}`;
  // Ảnh lỗi (file đã bị gỡ, mất mạng): quay về chữ cái đầu thay vì hiện ảnh vỡ.
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  if (src && src !== failedSrc)
    return (
      <img className={classes} src={fileUrl(src)} alt={decorative ? '' : label} onError={() => setFailedSrc(src)} />
    );
  if (decorative)
    return (
      <span className={classes} aria-hidden="true">
        {getInitials(name)}
      </span>
    );
  return (
    <span className={classes} role="img" aria-label={label}>
      {getInitials(name)}
    </span>
  );
}
