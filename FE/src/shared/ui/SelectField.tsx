import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { fieldControl, fieldLeadingIcon, fieldWithLeading, fieldWithTrailing } from './field-styles';
import { FieldShell } from './FieldShell';
import { IconChevronDown } from './Icon';
import { useFieldIds } from './use-field-ids';

export interface SelectOption {
  value: string;
  label: string;
}

interface SelectFieldProps extends ComponentProps<'select'> {
  label: string;
  options: SelectOption[];
  /** Dòng hiển thị khi chưa chọn gì, ví dụ "Chọn trường theo học…". */
  placeholder?: string;
  error?: string;
  hint?: ReactNode;
  labelAside?: ReactNode;
  leadingIcon?: ReactNode;
}

/**
 * Ô chọn dùng thẻ <select> gốc của trình duyệt (giữ đủ hỗ trợ bàn phím, trình đọc màn hình và
 * bảng chọn của điện thoại), chỉ khoác kiểu ô nhập của shadcn/ui.
 */
export function SelectField({
  label,
  options,
  placeholder,
  error,
  hint,
  labelAside,
  leadingIcon,
  id,
  required,
  className,
  ...selectProps
}: SelectFieldProps) {
  const { inputId, hintId, errorId, describedBy } = useFieldIds(id, Boolean(hint), Boolean(error));

  return (
    <FieldShell
      inputId={inputId}
      hintId={hintId}
      errorId={errorId}
      label={label}
      required={required}
      labelAside={labelAside}
      hint={hint}
      error={error}
    >
      <div className="tw:group tw:relative tw:flex tw:items-center">
        {leadingIcon && <span className={fieldLeadingIcon}>{leadingIcon}</span>}
        <select
          id={inputId}
          data-slot="select"
          className={cn(
            fieldControl,
            fieldWithTrailing,
            'tw:cursor-pointer tw:appearance-none',
            // <select> luôn khớp :read-only: bỏ kiểu ô khóa của fieldControl
            'tw:read-only:cursor-pointer tw:read-only:bg-field tw:read-only:text-foreground',
            // đang hiện dòng "Chọn …"
            "tw:has-[option[value='']:checked]:text-subtle-foreground",
            'tw:[&_option]:bg-card tw:[&_option]:text-foreground',
            leadingIcon && fieldWithLeading,
            className,
          )}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          aria-required={required || undefined}
          {...selectProps}
        >
          {placeholder !== undefined && (
            <option value="" disabled>
              {placeholder}
            </option>
          )}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="tw:pointer-events-none tw:absolute tw:right-3 tw:flex tw:text-muted-foreground">
          <IconChevronDown />
        </span>
      </div>
    </FieldShell>
  );
}
