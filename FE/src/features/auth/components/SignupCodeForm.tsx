import { useState, type FormEvent } from 'react';
import { ApiError, getErrorMessage } from '../../../services/http-client';
import { Alert, Button, IconArrowLeft, IconArrowRight } from '../../../shared/ui';
import { authApi } from '../api';
import { formatClock, useCountdown } from '../hooks/useCountdown';
import type { PendingSignup } from '../model/auth-schemas';
import { useAuth } from '../model/useAuth';
import { OtpInput } from './OtpInput';
import styles from './SignupCodeForm.module.css';

/** Mã đăng ký có hiệu lực 10 phút, gửi lại cách nhau 60 giây (BR-F14b-05). */
const VALIDITY_SECONDS = 600;
const COOLDOWN_SECONDS = 60;

interface SignupCodeFormProps {
  signup: PendingSignup;
  /** Quay lại form đăng ký, các ô đã điền vẫn còn. */
  onChangeEmail: () => void;
}

/** Bước 2 của đăng ký: nhập mã gửi tới email trường. Đúng mã thì có tài khoản và đăng nhập luôn. */
export function SignupCodeForm({ signup, onChangeEmail }: SignupCodeFormProps) {
  const { confirmSignup } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [sendCount, setSendCount] = useState(0);
  const validity = useCountdown(VALIDITY_SECONDS, sendCount);
  const cooldown = useCountdown(COOLDOWN_SECONDS, sendCount);
  const isExpired = validity === 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    if (code.length < 6) {
      setError('Nhập đủ 6 chữ số của mã.');
      return;
    }
    setIsConfirming(true);
    setError(null);
    try {
      await confirmSignup(signup.signupId, code); // thành công → GuestOnly đưa sang trang chọn ngành
    } catch (cause) {
      setError((cause instanceof ApiError && cause.fieldErrors.code) || getErrorMessage(cause));
      setCode('');
      setIsConfirming(false);
    }
  };

  const resend = async () => {
    setIsResending(true);
    setError(null);
    setNotice(null);
    try {
      await authApi.resendSignupCode(signup.signupId);
      setCode('');
      setSendCount((count) => count + 1);
      setNotice('Đã gửi mã mới. Mã cũ không còn dùng được.');
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setIsResending(false);
    }
  };

  const message = isExpired ? 'Mã đã hết hạn. Hãy gửi lại mã mới.' : error;

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <p className={styles.sentTo}>
        Đã gửi mã tới <strong>{signup.email}</strong>. Không thấy thư thì kiểm tra mục Spam.
      </p>

      <OtpInput value={code} onChange={setCode} error={message ?? undefined} disabled={isConfirming} />

      {message && <Alert>{message}</Alert>}
      {notice && !message && (
        <p className={styles.notice} role="status">
          {notice}
        </p>
      )}

      <div className={styles.meta}>
        <span>
          Mã còn hiệu lực <span className={styles.clock}>{formatClock(validity)}</span>
        </span>
        <button type="button" className={styles.link} disabled={cooldown > 0 || isResending} onClick={() => void resend()}>
          {isResending ? 'Đang gửi…' : cooldown > 0 ? `Gửi lại mã (${cooldown}s)` : 'Gửi lại mã'}
        </button>
      </div>

      <Button
        type="submit"
        size="lg"
        fullWidth
        disabled={isExpired}
        isLoading={isConfirming}
        loadingText="Đang tạo tài khoản…"
        trailingIcon={<IconArrowRight />}
      >
        Xác nhận
      </Button>

      <button type="button" className={styles.back} onClick={onChangeEmail}>
        <IconArrowLeft size={16} />
        Dùng email khác
      </button>
    </form>
  );
}
