import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { fieldControl, fieldLeadingIcon, fieldTrailing, fieldWithLeading, fieldWithTrailing } from './field-styles';
import { FieldShell } from './FieldShell';
import { useFieldIds } from './use-field-ids';

export interface TextFieldProps extends ComponentProps<'input'> {
  label: string;
  error?: string;
  hint?: ReactNode;
  /** Nội dung nhỏ bên phải nhãn, ví dụ "Khuyên dùng email .edu.vn". */
  labelAside?: ReactNode;
  /** Icon trang trí ở đầu ô nhập. */
  leadingIcon?: ReactNode;
  /** Phần tử ở cuối ô nhập, ví dụ nút hiện/ẩn mật khẩu. */
  trailing?: ReactNode;
}

/**
 * Ô nhập chữ có nhãn luôn hiển thị, lỗi nằm sát ô và được nối bằng aria-describedby.
 * React 19 nhận ref như prop thường, nên register() của react-hook-form gắn thẳng vào được.
 */
export function TextField({
  label,
  error,
  hint,
  labelAside,
  leadingIcon,
  trailing,
  id,
  required,
  className,
  ...inputProps
}: TextFieldProps) {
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
        <input
          id={inputId}
          data-slot="input"
          className={cn(fieldControl, leadingIcon && fieldWithLeading, trailing && fieldWithTrailing, className)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          aria-required={required || undefined}
          {...inputProps}
        />
        {trailing && <span className={fieldTrailing}>{trailing}</span>}
      </div>
    </FieldShell>
  );
}
