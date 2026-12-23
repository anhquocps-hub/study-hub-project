import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { fieldControl } from './field-styles';
import { FieldShell } from './FieldShell';
import { useFieldIds } from './use-field-ids';

interface TextAreaProps extends ComponentProps<'textarea'> {
  label: string;
  error?: string;
  hint?: ReactNode;
  /** Nội dung nhỏ bên phải nhãn, ví dụ bộ đếm "120 / 500". */
  labelAside?: ReactNode;
}

/** Ô nhập nhiều dòng, cùng khung nhãn/gợi ý/lỗi với TextField. */
export function TextArea({ label, error, hint, labelAside, id, required, className, rows = 5, ...textareaProps }: TextAreaProps) {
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
      <textarea
        id={inputId}
        rows={rows}
        data-slot="textarea"
        className={cn(fieldControl, 'tw:min-h-30 tw:resize-y tw:py-3', className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        aria-required={required || undefined}
        {...textareaProps}
      />
    </FieldShell>
  );
}
