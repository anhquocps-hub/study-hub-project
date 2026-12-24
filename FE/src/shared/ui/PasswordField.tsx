import { useState } from 'react';
import { IconEye, IconEyeOff } from './Icon';
import { TextField, type TextFieldProps } from './TextField';

type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'trailing'>;

/** Ô mật khẩu có nút hiện/ẩn ở cuối ô. */
export function PasswordField(props: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <TextField
      {...props}
      type={isVisible ? 'text' : 'password'}
      trailing={
        <button
          type="button"
          className="tw:grid tw:size-9 tw:cursor-pointer tw:place-items-center tw:rounded-md tw:text-muted-foreground tw:transition-colors tw:outline-none tw:hover:bg-muted tw:hover:text-foreground tw:focus-visible:ring-[3px] tw:focus-visible:ring-ring/40"
          onClick={() => setIsVisible((visible) => !visible)}
          aria-label={isVisible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
          aria-pressed={isVisible}
        >
          {isVisible ? <IconEyeOff /> : <IconEye />}
        </button>
      }
    />
  );
}
