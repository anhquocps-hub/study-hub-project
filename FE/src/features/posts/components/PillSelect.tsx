import { ChevronDown, type LucideIcon } from 'lucide-react';
import { Fragment, useState } from 'react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../../../shared/ui';
import styles from './PillSelect.module.css';

const WIDE_QUERY = '(min-width: 641px)';

export interface PillOption<T extends string> {
  value: T;
  label: string;
  icon: LucideIcon;
  /** Mô tả ngắn, hiện thành tooltip khi trỏ chuột hoặc di phím tới mục. */
  description?: string;
}

interface PillSelectProps<T extends string> {
  /** Tên của ô chọn, vd "Loại bài viết". Nút đọc thành "Loại bài viết: Bài viết thường". */
  label: string;
  value: T;
  options: readonly PillOption<T>[];
  onChange: (value: T) => void;
  disabled?: boolean;
  tone?: 'neutral' | 'accent';
}

/**
 * Viên chọn nhỏ trong hộp soạn bài (loại bài, nơi đăng): thay cho <select> của trình duyệt,
 * vốn hiện danh sách trắng không theo theme và mũi tên gần như không thấy ở theme sáng.
 */
export function PillSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  tone = 'neutral',
}: PillSelectProps<T>) {
  const selected = options.find((option) => option.value === value) ?? options[0];
  const SelectedIcon = selected.icon;
  // Tooltip là một lớp riêng nên Esc đầu tiên chỉ đóng tooltip; giữ trạng thái mở để Esc đóng luôn danh sách.
  const [open, setOpen] = useState(false);
  // Màn hẹp không đủ chỗ bên phải danh sách: tooltip hiện bên dưới mục. Tính lúc mở cho khỏi theo dõi resize.
  const [tooltipSide, setTooltipSide] = useState<'right' | 'bottom'>('right');
  const changeOpen = (next: boolean) => {
    if (next) setTooltipSide((window.matchMedia?.(WIDE_QUERY).matches ?? true) ? 'right' : 'bottom');
    setOpen(next);
  };

  return (
    <DropdownMenu open={open} onOpenChange={changeOpen}>
      <DropdownMenuTrigger asChild disabled={disabled}>
        <button
          type="button"
          className={`${styles.trigger} ${tone === 'accent' ? styles.accent : ''}`}
          aria-label={`${label}: ${selected.label}`}
        >
          <SelectedIcon size={14} aria-hidden="true" className={styles.icon} />
          <span className={styles.value}>{selected.label}</span>
          <ChevronDown size={14} aria-hidden="true" className={styles.caret} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className={styles.menu}>
        <TooltipProvider delayDuration={300}>
          <DropdownMenuRadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
            {options.map((option) => {
              const Icon = option.icon;
              const item = (
                <DropdownMenuRadioItem value={option.value} className={styles.item}>
                  <Icon size={16} aria-hidden="true" className={styles.itemIcon} />
                  <span className={styles.itemLabel}>{option.label}</span>
                </DropdownMenuRadioItem>
              );
              if (!option.description) return <Fragment key={option.value}>{item}</Fragment>;
              return (
                <Tooltip key={option.value}>
                  <TooltipTrigger asChild>{item}</TooltipTrigger>
                  <TooltipContent
                    side={tooltipSide}
                    collisionPadding={8}
                    sideOffset={8}
                    className={styles.tooltip}
                    onEscapeKeyDown={() => setOpen(false)}
                  >
                    {option.description}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </DropdownMenuRadioGroup>
        </TooltipProvider>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
