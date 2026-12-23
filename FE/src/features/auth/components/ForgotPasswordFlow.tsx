import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import {
  Alert,
  Button,
  ButtonLink,
  IconArrowLeft,
  IconArrowRight,
  IconLock,
  IconMail,
  IconShieldCheck,
  PasswordField,
  TextField,
} from '../../../shared/ui';
import { authApi } from '../api';
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  type ForgotPasswordInput,
  type ResetPasswordInput,
} from '../model/auth-schemas';
import { OtpInput } from './OtpInput';
import styles from './ForgotPasswordFlow.module.css';

/** Mã OTP có hiệu lực 5 phút (theo thiết kế). */
export const OTP_VALIDITY_SECONDS = 300;
/** Sau mỗi lần gửi mã phải chờ 60 giây mới được gửi lại. */
export const RESEND_COOLDOWN_SECONDS = 60;

function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

/** Đếm lùi từng giây từ `seconds`; đổi `resetKey` thì đếm lại từ đầu. */
function useCountdown(seconds: number, resetKey: number) {
  const [remaining, setRemaining] = useState(seconds);

  useEffect(() => {
    setRemaining(seconds);
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const left = Math.max(0, seconds - Math.floor((Date.now() - startedAt) / 1000));
      setRemaining(left);
      if (left === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds, resetKey]);

  return remaining;
}

function EmailStep({ defaultEmail, onSent }: { defaultEmail: string; onSent: (email: string) => void }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    defaultValues: { email: defaultEmail },
  });

  const submit = handleSubmit(async ({ email }) => {
    try {
      await authApi.requestPasswordReset(email);
      onSent(email);
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error) });
    }
  });

  return (
    <section className={`${styles.card} ${styles.cardNarrow}`} aria-labelledby="forgot-title">
      <header className={styles.header}>
        <div>
          <h1 id="forgot-title" className={styles.title}>
            Quên mật khẩu?
          </h1>
          <p className={styles.description}>
            Nhập email bạn đã dùng để đăng ký. UniSpace sẽ gửi mã OTP 6 số để bạn đặt mật khẩu mới.
          </p>
        </div>
        <span className={styles.emblem} aria-hidden="true">
          <IconShieldCheck size={24} />
        </span>
      </header>

      <form className={styles.form} onSubmit={submit} noValidate>
        {errors.root?.server && <Alert>{errors.root.server.message}</Alert>}
        <TextField
          label="Địa chỉ email của bạn"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="vd: 21110034@student.hcmute.edu.vn"
          required
          leadingIcon={<IconMail />}
          error={errors.email?.message}
          {...register('email')}
        />
        <p className={styles.note}>
          Mã OTP sẽ có hiệu lực trong 5 phút. Vui lòng kiểm tra cả hòm thư Spam nếu chưa nhận được.
        </p>
        <Button
          type="submit"
          size="lg"
          fullWidth
          isLoading={isSubmitting}
          loadingText="Đang gửi mã…"
          trailingIcon={<IconArrowRight />}
        >
          Gửi mã xác thực OTP
        </Button>
      </form>

      <nav className={styles.links} aria-label="Điều hướng">
        <Link to="/login" className={styles.backLink}>
          <IconArrowLeft size={16} />
          Quay lại đăng nhập
        </Link>
      </nav>
    </section>
  );
}

function OtpStep({
  email,
  onChangeEmail,
  onVerified,
}: {
  email: string;
  onChangeEmail: () => void;
  onVerified: (resetToken: string) => void;
}) {
  const [otp, setOtp] = useState('');
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [sendCount, setSendCount] = useState(0);
  const [resendError, setResendError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const validity = useCountdown(OTP_VALIDITY_SECONDS, sendCount);
  const cooldown = useCountdown(RESEND_COOLDOWN_SECONDS, sendCount);
  const isExpired = validity === 0;

  const resend = async () => {
    setIsResending(true);
    setResendError(null);
    try {
      await authApi.requestPasswordReset(email);
      setOtp('');
      setVerifyError(null);
      setSendCount((count) => count + 1);
    } catch (error) {
      setResendError(getErrorMessage(error));
    } finally {
      setIsResending(false);
    }
  };

  const verify = async () => {
    if (otp.length < 6) {
      setVerifyError('Nhập đủ 6 chữ số của mã OTP.');
      return;
    }
    setIsVerifying(true);
    setVerifyError(null);
    try {
      onVerified(await authApi.verifyResetOtp(email, otp));
    } catch (error) {
      setVerifyError(getErrorMessage(error));
      setIsVerifying(false);
    }
  };

  return (
    <section className={`${styles.card} ${styles.cardWide}`} aria-labelledby="otp-title">
      <span className={styles.strip} aria-hidden="true" />
      <header className={styles.header}>
        <div>
          <h1 id="otp-title" className={styles.title}>
            Xác thực mã bảo mật OTP
          </h1>
          <p className={styles.description}>
            Mã 6 số đã được gửi tới{' '}
            <span className={styles.email}>{email}</span>{' '}
            <button type="button" className={styles.changeEmail} onClick={onChangeEmail}>
              (thay đổi email)
            </button>
          </p>
        </div>
        <span className={`${styles.emblem} ${styles.emblemRound}`} aria-hidden="true">
          <IconShieldCheck size={24} />
        </span>
      </header>

      <div className={styles.otpArea}>
        <OtpInput value={otp} onChange={setOtp} error={isExpired ? 'expired' : undefined} />
        <p className={styles.micro}>Có thể dán cả 6 số cùng lúc.</p>

        {isExpired && <Alert>Mã đã hết hạn, vui lòng gửi lại mã.</Alert>}
        {!isExpired && verifyError && <Alert>{verifyError}</Alert>}
        {resendError && <Alert>{resendError}</Alert>}

        <div className={styles.timer}>
          <p className={styles.clock}>
            Mã sẽ hết hiệu lực trong: <span className={styles.clockValue}>{formatClock(validity)}</span>
          </p>
          <p className={styles.resendRow}>
            <button
              type="button"
              className={styles.resend}
              disabled={cooldown > 0 || isResending}
              onClick={() => void resend()}
            >
              {cooldown > 0 ? `Gửi lại OTP (${cooldown}s)` : 'Gửi lại OTP'}
            </button>
          </p>
        </div>

        <Button
          size="lg"
          fullWidth
          trailingIcon={<IconArrowRight />}
          disabled={isExpired}
          isLoading={isVerifying}
          loadingText="Đang kiểm tra mã…"
          onClick={() => void verify()}
        >
          Xác nhận &amp; Tiếp tục
        </Button>
      </div>

      <footer className={styles.otpFooter}>
        <button type="button" className={styles.backButton} onClick={onChangeEmail}>
          <IconArrowLeft size={16} />
          Quay lại bước trước
        </button>
      </footer>
    </section>
  );
}

function ResetStep({ resetToken, onDone, onRestart }: { resetToken: string; onDone: () => void; onRestart: () => void }) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordInput>({ resolver: zodResolver(resetPasswordSchema), mode: 'onTouched' });

  const submit = handleSubmit(async ({ password }) => {
    try {
      await authApi.resetPassword(resetToken, password);
      onDone();
    } catch (error) {
      setError('root.server', { message: getErrorMessage(error) });
    }
  });

  return (
    <section className={`${styles.card} ${styles.cardNarrow}`} aria-labelledby="reset-title">
      <header className={styles.header}>
        <div>
          <h1 id="reset-title" className={styles.title}>
            Đặt mật khẩu mới
          </h1>
          <p className={styles.description}>Ít nhất 8 ký tự, có cả chữ và số.</p>
        </div>
        <span className={styles.emblem} aria-hidden="true">
          <IconLock size={24} />
        </span>
      </header>

      <form className={styles.form} onSubmit={submit} noValidate>
        {errors.root?.server && (
          <Alert>
            {errors.root.server.message}{' '}
            <button type="button" className={styles.changeEmail} onClick={onRestart}>
              Gửi lại mã
            </button>
          </Alert>
        )}
        <PasswordField
          label="Mật khẩu mới"
          autoComplete="new-password"
          required
          leadingIcon={<IconLock />}
          error={errors.password?.message}
          {...register('password')}
        />
        <PasswordField
          label="Nhập lại mật khẩu mới"
          autoComplete="new-password"
          required
          leadingIcon={<IconShieldCheck />}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" size="lg" fullWidth isLoading={isSubmitting} loadingText="Đang lưu…">
          Lưu mật khẩu mới
        </Button>
      </form>
    </section>
  );
}

function DoneStep() {
  return (
    <section className={`${styles.card} ${styles.cardNarrow}`} aria-labelledby="done-title">
      <header className={styles.header}>
        <div>
          <h1 id="done-title" className={styles.title}>
            Đã đặt lại mật khẩu
          </h1>
          <p className={styles.description} role="status">
            Mật khẩu mới đã có hiệu lực. Hãy đăng nhập lại bằng mật khẩu này.
          </p>
        </div>
        <span className={`${styles.emblem} ${styles.emblemRound}`} aria-hidden="true">
          <IconShieldCheck size={24} />
        </span>
      </header>
      <ButtonLink to="/login" size="lg">
        Đăng nhập
      </ButtonLink>
    </section>
  );
}

type Step = { name: 'email' } | { name: 'otp' } | { name: 'reset'; resetToken: string } | { name: 'done' };

/**
 * Quên mật khẩu: nhập email → nhập OTP → đặt mật khẩu mới → xong.
 * Bước giữ trong state của trang; F5 thì quay lại bước 1.
 */
export function ForgotPasswordFlow() {
  const [email, setEmail] = useState('');
  const [step, setStep] = useState<Step>({ name: 'email' });
  const restart = () => setStep({ name: 'email' });

  return (
    <main className={styles.page}>
      {step.name === 'email' && (
        <EmailStep
          defaultEmail={email}
          onSent={(sentTo) => {
            setEmail(sentTo);
            setStep({ name: 'otp' });
          }}
        />
      )}
      {step.name === 'otp' && (
        <OtpStep
          email={email}
          onChangeEmail={restart}
          onVerified={(resetToken) => setStep({ name: 'reset', resetToken })}
        />
      )}
      {step.name === 'reset' && (
        <ResetStep resetToken={step.resetToken} onDone={() => setStep({ name: 'done' })} onRestart={restart} />
      )}
      {step.name === 'done' && <DoneStep />}
    </main>
  );
}
