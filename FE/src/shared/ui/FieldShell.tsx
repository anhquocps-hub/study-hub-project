// Khung chung của một ô form: dòng nhãn (kèm ghi chú bên phải nếu có), ô nhập, dòng gợi ý, dòng lỗi.
// TextField, TextArea và SelectField dùng chung khung này để mọi ô trông giống nhau.
import type { ReactNode } from 'react';
import { fieldErrorText } from './field-styles';
import { IconAlertCircle } from './Icon';

interface FieldShellProps {
  inputId: string;
  hintId: string;
  errorId: string;
  label: string;
  required?: boolean;
  labelAside?: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
}

export function FieldShell({ inputId, hintId, errorId, label, required, labelAside, hint, error, children }: FieldShellProps) {
  return (
    // align-content start: giữ ô thẳng hàng khi ô bên cạnh trong cùng hàng có dòng lỗi
    <div className="tw:grid tw:min-w-0 tw:content-start tw:gap-2">
      <div className="tw:flex tw:flex-wrap tw:items-baseline tw:justify-between tw:gap-x-2 tw:gap-y-1">
        <label htmlFor={inputId} className="tw:text-xs tw:leading-4 tw:font-medium tw:text-foreground">
          {label}
          {required && (
            <span className="tw:ml-1 tw:text-primary" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {labelAside}
      </div>
      {children}
      {hint && (
        <p id={hintId} className="tw:text-xs tw:leading-4 tw:text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={fieldErrorText}>
          <IconAlertCircle size={16} />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
