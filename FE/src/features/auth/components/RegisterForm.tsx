import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { universityOfEmail, useUniversities } from '../../academic';
import { ApiError, GENERIC_ERROR } from '../../../services/http-client';
import {
  Alert,
  Button,
  Checkbox,
  IconArrowRight,
  IconHash,
  IconIdCard,
  IconLock,
  IconMail,
  IconShieldCheck,
  PasswordField,
  TextField,
} from '../../../shared/ui';
import { authApi } from '../api';
import { registerSchema, type PendingSignup, type RegisterInput } from '../model/auth-schemas';
import styles from './AuthForm.module.css';
import { PasswordStrengthMeter } from './PasswordStrengthMeter';

/** Các ô mà BE có thể trả lỗi riêng (fieldErrors) để hiện ngay dưới ô đó. */
const SERVER_FIELDS = ['fullName', 'email', 'studentId', 'password'] as const;

const EMPTY: RegisterInput = {
  fullName: '',
  email: '',
  studentId: '',
  password: '',
  confirmPassword: '',
  acceptTerms: false,
};

const UNSUPPORTED = 'Chỉ nhận email sinh viên của các trường được hỗ trợ.';

/** "ĐH Công nghệ Thông tin – ĐHQG-HCM (UIT)" → "UIT" */
const shortName = (name: string) => name.match(/\(([^)]+)\)\s*$/)?.[1] ?? name;

interface RegisterFormProps {
  /** Các ô đã điền, khi quay lại từ bước nhập mã. */
  initialValues?: RegisterInput;
  onCodeSent: (signup: PendingSignup, values: RegisterInput) => void;
}

/** Bước 1 của đăng ký (F14b): chỉ nhận email trường; trường được nhận ra từ đuôi email. */
export function RegisterForm({ initialValues = EMPTY, onCodeSent }: RegisterFormProps) {
  const { state: universities } = useUniversities();
  const {
    register,
    control,
    handleSubmit,
    setError,
    trigger,
    formState: { errors, isSubmitting, submitCount, touchedFields },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
    defaultValues: initialValues,
  });
  const password = useWatch({ control, name: 'password' });
  const email = useWatch({ control, name: 'email' });

  const supported =
    universities.status === 'success' ? universities.data.filter((university) => university.emailDomains?.length) : [];
  const school = universityOfEmail(email, supported);
  // Gõ xong email mà không thuộc trường nào thì báo ngay. Chưa tải được danh sách thì để BE kiểm tra khi gửi form.
  const isUnsupported =
    supported.length > 0 &&
    !school &&
    (touchedFields.email || submitCount > 0) &&
    registerSchema.shape.email.safeParse(email).success;

  const handleRegister = handleSubmit(async (values) => {
    try {
      onCodeSent(await authApi.register(values), values);
    } catch (error) {
      if (!(error instanceof ApiError)) {
        setError('root.server', { message: GENERIC_ERROR });
        return;
      }
      let hasFieldError = false;
      for (const name of SERVER_FIELDS) {
        const message = error.fieldErrors[name];
        if (message) {
          setError(name, { message }, { shouldFocus: !hasFieldError });
          hasFieldError = true;
        }
      }
      if (!hasFieldError) setError('root.server', { message: error.message });
    }
  });

  return (
    <form className={styles.form} onSubmit={handleRegister} noValidate>
      {errors.root?.server && <Alert>{errors.root.server.message}</Alert>}

      <div className={`${styles.row} ${styles.rowName}`}>
        <TextField
          label="Họ và tên đầy đủ"
          autoComplete="name"
          placeholder="vd: Nguyễn Minh Tuấn"
          required
          leadingIcon={<IconIdCard />}
          error={errors.fullName?.message}
          {...register('fullName')}
        />
        <TextField
          label="Mã số SV (tùy chọn)"
          autoComplete="off"
          placeholder="vd: 21110034"
          leadingIcon={<IconHash />}
          error={errors.studentId?.message}
          {...register('studentId')}
        />
      </div>

      <TextField
        label="Email trường"
        type="email"
        inputMode="email"
        autoComplete="email"
        placeholder="vd: 22520001@gm.uit.edu.vn"
        required
        leadingIcon={<IconMail />}
        hint={
          school ? (
            <span className={styles.school}>{school.name}</span>
          ) : isUnsupported ? undefined : (
            'Mã xác minh sẽ được gửi tới email này.'
          )
        }
        error={errors.email?.message ?? (isUnsupported ? UNSUPPORTED : undefined)}
        {...register('email')}
      />
      {isUnsupported && (
        <div className={styles.schools}>
          <p>Các trường đang hỗ trợ:</p>
          <ul>
            {supported.map((university) => (
              <li key={university.id}>
                <strong>{shortName(university.name)}</strong>{' '}
                {university.emailDomains?.map((domain) => `@${domain}`).join(', ')}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className={`${styles.row} ${styles.rowPassword}`}>
        <PasswordField
          label="Mật khẩu"
          autoComplete="new-password"
          placeholder="Tối thiểu 8 ký tự"
          required
          leadingIcon={<IconLock />}
          error={errors.password?.message}
          {...register('password', {
            // Đổi mật khẩu sau khi đã nhập ô xác nhận thì kiểm tra lại ô xác nhận
            onChange: () => {
              if (touchedFields.confirmPassword) void trigger('confirmPassword');
            },
          })}
        />
        <PasswordField
          label="Xác nhận mật khẩu"
          autoComplete="new-password"
          placeholder="Nhập lại mật khẩu"
          required
          leadingIcon={<IconShieldCheck />}
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
      </div>

      <PasswordStrengthMeter password={password} />

      <Checkbox error={errors.acceptTerms?.message} {...register('acceptTerms')}>
        Tôi đồng ý với <strong>Điều khoản dịch vụ</strong> và <strong>Tiêu chuẩn cộng đồng</strong> của UniSpace.
      </Checkbox>

      <Button
        type="submit"
        size="lg"
        fullWidth
        isLoading={isSubmitting}
        loadingText="Đang gửi mã…"
        trailingIcon={<IconArrowRight />}
      >
        Tạo tài khoản
      </Button>
    </form>
  );
}
