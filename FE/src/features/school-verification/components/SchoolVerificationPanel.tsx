import { BadgeCheck } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { getErrorMessage, ApiError } from '../../../services/http-client';
import {
  Alert,
  Button,
  ButtonLink,
  ConfirmDialog,
  ErrorState,
  IconMail,
  IconSchool,
  Skeleton,
  TextField,
  toast,
} from '../../../shared/ui';
import { OtpInput } from '../../auth';
import { schoolVerificationApi } from '../api';
import { schoolEmailError, type SchoolVerification } from '../model/school-verification-schemas';
import styles from './SchoolVerification.module.css';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: SchoolVerification };

/** Đồng hồ cập nhật mỗi giây, cho đếm lùi hết hạn mã và chờ gửi lại. */
function useNow(active: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now;
}

const secondsUntil = (iso: string | null, now: number) =>
  iso ? Math.max(0, Math.ceil((new Date(iso).getTime() - now) / 1000)) : 0;

function clock(total: number) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function shortName(name: string) {
  return name.match(/\(([^)]+)\)\s*$/)?.[1] ?? name;
}

interface SchoolVerificationPanelProps {
  /** Trang quay lại sau khi xác minh xong, ví dụ cộng đồng vừa bị chặn. */
  next?: string | null;
}

/**
 * F14 — xác minh là sinh viên của trường bằng mã gửi vào email trường.
 * Ba trạng thái: chưa xác minh (nhập email) → đang chờ mã (nhập 6 số) → đã xác minh.
 */
export function SchoolVerificationPanel({ next }: SchoolVerificationPanelProps) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [editingEmail, setEditingEmail] = useState(false);
  /** Email đầy đủ vừa gửi mã (BE chỉ trả bản che), để nút "Gửi lại mã" gửi đúng hộp thư đó. */
  const [sentTo, setSentTo] = useState<string | null>(null);

  const fetchStatus = useCallback((signal?: AbortSignal) => {
    setLoad({ status: 'loading' });
    schoolVerificationApi
      .getStatus(signal)
      .then((data) => setLoad({ status: 'ready', data }))
      .catch((error: unknown) => {
        if (!signal?.aborted) setLoad({ status: 'error', message: getErrorMessage(error) });
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchStatus(controller.signal);
    return () => controller.abort();
  }, [fetchStatus]);

  if (load.status === 'loading') {
    return (
      <section className={styles.card} aria-busy="true" aria-label="Đang tải trạng thái xác minh">
        <Skeleton className="tw:h-6 tw:w-2/3" />
        <Skeleton className="tw:h-4 tw:w-full" />
        <Skeleton className="tw:h-11 tw:w-full" />
      </section>
    );
  }
  if (load.status === 'error') {
    return <ErrorState title="Không tải được trạng thái xác minh" message={load.message} onRetry={() => fetchStatus()} />;
  }

  const data = load.data;
  const update = (next: SchoolVerification) => {
    setEditingEmail(false);
    setLoad({ status: 'ready', data: next });
  };

  if (!data.university) {
    return (
      <Intro title="Chọn trường trước khi xác minh">
        Hồ sơ của bạn chưa có trường. <Link to="/profile/edit">Cập nhật hồ sơ</Link> rồi quay lại đây để xác minh.
      </Intro>
    );
  }
  if (data.status === 'VERIFIED') return <VerifiedView data={data} next={next} onRemoved={() => fetchStatus()} />;
  if (!data.supported) {
    return (
      <Intro title={`${shortName(data.university.name)} chưa hỗ trợ xác minh`}>
        Trường của bạn chưa được thêm tên miền email sinh viên nên chưa xác minh được. Hãy liên hệ quản trị viên
        UniSpace nếu trường bạn có email sinh viên.
      </Intro>
    );
  }
  if (data.status === 'PENDING' && !editingEmail) {
    return (
      <CodeStep data={data} sentTo={sentTo} next={next} onChange={update} onChangeEmail={() => setEditingEmail(true)} />
    );
  }
  return (
    <EmailStep
      data={data}
      initialEmail={sentTo ?? ''}
      onSent={(result, email) => {
        setSentTo(email);
        update(result);
      }}
    />
  );
}

function Intro({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.card} aria-labelledby="school-verify-title">
      <header className={styles.header}>
        <span className={styles.emblem} aria-hidden="true">
          <IconSchool size={24} />
        </span>
        <div>
          <h1 id="school-verify-title" className={styles.title}>
            {title}
          </h1>
          <p className={styles.lead}>{children}</p>
        </div>
      </header>
    </section>
  );
}

function EmailStep({
  data,
  initialEmail,
  onSent,
}: {
  data: SchoolVerification;
  initialEmail: string;
  onSent: (next: SchoolVerification, email: string) => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [fieldError, setFieldError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const school = shortName(data.university!.name);
  const example = `mssv@${data.domains[0]}`;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const invalid = schoolEmailError(email, data.domains);
    setFieldError(invalid ?? undefined);
    setFormError(null);
    if (invalid) return;
    setBusy(true);
    try {
      onSent(await schoolVerificationApi.sendCode(email), email.trim().toLowerCase());
    } catch (error) {
      if (error instanceof ApiError && error.fieldErrors.email) setFieldError(error.fieldErrors.email);
      else setFormError(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.card} aria-labelledby="school-verify-title">
      <header className={styles.header}>
        <span className={styles.emblem} aria-hidden="true">
          <IconSchool size={24} />
        </span>
        <div>
          <h1 id="school-verify-title" className={styles.title}>
            Xác minh bạn là sinh viên {school}
          </h1>
          <p className={styles.lead}>
            Nhập email do trường cấp. UniSpace gửi một mã 6 số vào hộp thư đó; nhập đúng mã là xong. Đã xác minh thì
            bạn có huy hiệu trên hồ sơ và vào được cộng đồng nội bộ của trường.
          </p>
        </div>
      </header>

      <form className={styles.form} onSubmit={(e) => void submit(e)} noValidate>
        <TextField
          label="Email trường"
          name="schoolEmail"
          type="email"
          autoComplete="email"
          inputMode="email"
          placeholder={example}
          leadingIcon={<IconMail size={16} />}
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldError) setFieldError(undefined);
          }}
          error={fieldError}
          hint={`Đuôi email hợp lệ: ${data.domains.map((d) => `@${d}`).join(', ')}`}
        />
        {formError && <Alert>{formError}</Alert>}
        <p className={styles.note}>
          Email trường chỉ dùng để xác minh. Người khác không thấy địa chỉ này; bạn gỡ xác minh lúc nào cũng được.
        </p>
        <div className={styles.actions}>
          <Button type="submit" isLoading={busy} loadingText="Đang gửi mã…">
            Gửi mã xác minh
          </Button>
        </div>
      </form>
    </section>
  );
}

function CodeStep({
  data,
  sentTo,
  next,
  onChange,
  onChangeEmail,
}: {
  data: SchoolVerification;
  sentTo: string | null;
  next?: string | null;
  onChange: (next: SchoolVerification) => void;
  onChangeEmail: () => void;
}) {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<'confirm' | 'resend' | null>(null);
  const now = useNow(true);
  const validity = secondsUntil(data.codeExpiresAt, now);
  const cooldown = secondsUntil(data.resendAvailableAt, now);
  const expired = validity === 0;
  const school = shortName(data.university!.name);

  const confirm = async (event: FormEvent) => {
    event.preventDefault();
    if (code.length < 6) {
      setError('Nhập đủ 6 chữ số của mã.');
      return;
    }
    setBusy('confirm');
    setError(null);
    try {
      const result = await schoolVerificationApi.confirmCode(code);
      toast.success(`Đã xác minh bạn là sinh viên ${school}.`);
      if (next) void navigate(next);
      else onChange(result);
    } catch (err) {
      setCode('');
      setError(getErrorMessage(err));
      if (err instanceof ApiError && err.code === 'CODE_EXPIRED') {
        onChange({ ...data, codeExpiresAt: new Date().toISOString() });
      }
      setBusy(null);
    }
  };

  const resend = async () => {
    setBusy('resend');
    setError(null);
    // Tải lại trang thì chỉ còn email đã che: quay về bước nhập email để người dùng nhập lại.
    if (!sentTo) {
      onChangeEmail();
      return;
    }
    try {
      setCode('');
      onChange(await schoolVerificationApi.sendCode(sentTo));
      toast.success('Đã gửi mã mới.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className={styles.card} aria-labelledby="school-verify-title">
      <header className={styles.header}>
        <span className={styles.emblem} aria-hidden="true">
          <IconMail size={24} />
        </span>
        <div>
          <h1 id="school-verify-title" className={styles.title}>
            Nhập mã xác minh
          </h1>
          <p className={styles.lead}>
            Mã 6 số đã được gửi tới <strong>{data.email}</strong>. Không thấy thư? Hãy xem cả thư mục Spam.
          </p>
        </div>
      </header>

      <form className={styles.otp} onSubmit={(e) => void confirm(e)} noValidate>
        <div className={styles.otpBox}>
          <OtpInput value={code} onChange={setCode} disabled={expired || busy !== null} error={error ?? undefined} />
        </div>
        <div className={styles.timer} aria-live="polite">
          {expired ? (
            <span>Mã đã hết hạn. Hãy gửi mã mới.</span>
          ) : (
            <span>
              Mã hết hạn sau <span className={styles.clock}>{clock(validity)}</span>
            </span>
          )}
          <button type="button" className={styles.linkButton} disabled={cooldown > 0 || busy !== null} onClick={() => void resend()}>
            {cooldown > 0 ? `Gửi lại mã (${cooldown}s)` : 'Gửi lại mã'}
          </button>
        </div>
        {error && <Alert>{error}</Alert>}
        <div className={styles.actions}>
          <Button type="submit" disabled={expired} isLoading={busy === 'confirm'} loadingText="Đang kiểm tra…">
            Xác minh
          </Button>
          <button type="button" className={styles.linkButton} onClick={onChangeEmail} disabled={busy !== null}>
            Dùng email khác
          </button>
        </div>
      </form>
    </section>
  );
}

function VerifiedView({
  data,
  next,
  onRemoved,
}: {
  data: SchoolVerification;
  next?: string | null;
  onRemoved: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const school = shortName(data.university!.name);
  const verifiedAt = data.verifiedAt ? new Date(data.verifiedAt).toLocaleDateString('vi-VN') : null;

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await schoolVerificationApi.removeVerification();
      toast.success('Đã gỡ xác minh trường.');
      setConfirming(false);
      onRemoved();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={styles.card} aria-labelledby="school-verify-title">
      <header className={styles.header}>
        <span className={`${styles.emblem} ${styles.emblemDone}`} aria-hidden="true">
          <BadgeCheck size={24} />
        </span>
        <div>
          <h1 id="school-verify-title" className={styles.title}>
            Bạn đã xác minh là sinh viên {school}
          </h1>
          <p className={styles.lead}>Hồ sơ của bạn có huy hiệu “Đã xác minh” và bạn vào được cộng đồng nội bộ của trường.</p>
        </div>
      </header>
      <dl className={styles.facts}>
        <div>
          <dt>Trường</dt>
          <dd>{data.university!.name}</dd>
        </div>
        <div>
          <dt>Email trường</dt>
          <dd>{data.email}</dd>
        </div>
        {verifiedAt && (
          <div>
            <dt>Ngày xác minh</dt>
            <dd>{verifiedAt}</dd>
          </div>
        )}
      </dl>
      <p className={styles.note}>Đổi trường trong hồ sơ thì huy hiệu sẽ mất và bạn cần xác minh lại với trường mới.</p>
      <div className={styles.actions}>
        {next && <ButtonLink to={next}>Tiếp tục</ButtonLink>}
        <Button variant="secondary" onClick={() => setConfirming(true)}>
          Gỡ xác minh
        </Button>
      </div>
      {confirming && (
        <ConfirmDialog
          title="Gỡ xác minh trường?"
          message={`Huy hiệu sẽ mất và bạn không tham gia thêm được cộng đồng nội bộ của ${school}. Các cộng đồng đã tham gia vẫn giữ nguyên.`}
          confirmLabel="Gỡ xác minh"
          isBusy={busy}
          error={error}
          onConfirm={() => void remove()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  );
}
