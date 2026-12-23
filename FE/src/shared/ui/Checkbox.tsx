import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { fieldErrorText } from './field-styles';
import { IconAlertCircle, IconCheck } from './Icon';
import { useFieldIds } from './use-field-ids';

interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type' | 'children'> {
  children: ReactNode;
  error?: string;
}

/**
 * Ô tích có nhãn bấm được, kiểu Checkbox của shadcn/ui. Vẫn dùng thẻ checkbox gốc (ẩn đi) để giữ hỗ trợ
 * bàn phím, trình đọc màn hình và register() của react-hook-form.
 */
export function Checkbox({ children, error, id, className, ...inputProps }: CheckboxProps) {
  const { inputId, errorId, describedBy } = useFieldIds(id, false, Boolean(error));

  return (
    <div className="tw:grid tw:gap-2">
      <label
        htmlFor={inputId}
        className="tw:relative tw:flex tw:cursor-pointer tw:items-start tw:gap-3 tw:text-xs tw:leading-5 tw:text-muted-foreground tw:[&_strong]:font-semibold tw:[&_strong]:text-foreground"
      >
        <input
          id={inputId}
          type="checkbox"
          data-slot="checkbox"
          className={cn('tw:peer tw:absolute tw:top-0.5 tw:left-0 tw:m-0 tw:size-4 tw:cursor-pointer tw:opacity-0', className)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          {...inputProps}
        />
        <span
          aria-hidden="true"
          className={cn(
            'tw:mt-0.5 tw:grid tw:size-4 tw:flex-none tw:place-items-center tw:rounded-xs tw:border tw:border-subtle-foreground tw:bg-field tw:text-transparent',
            'tw:transition-colors tw:duration-150',
            'tw:peer-checked:border-primary tw:peer-checked:bg-primary tw:peer-checked:text-primary-foreground',
            'tw:peer-focus-visible:ring-[3px] tw:peer-focus-visible:ring-ring/40',
            'tw:peer-aria-invalid:border-destructive',
            'tw:peer-disabled:opacity-60',
          )}
        >
          <IconCheck size={16} />
        </span>
        <span>{children}</span>
      </label>
      {error && (
        <p id={errorId} className={fieldErrorText}>
          <IconAlertCircle size={16} />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
