import { useState } from 'react';
import { Link } from 'react-router';
import { AuthLayout, RegisterForm, SignupCodeForm, type PendingSignup, type RegisterInput } from '../features/auth';
import { IconLogIn } from '../shared/ui';

const footer = (
  <>
    <span>Đã có tài khoản UniSpace?</span>
    <Link to="/login">
      Đăng nhập ngay <IconLogIn size={16} />
    </Link>
  </>
);

/** Hai bước: điền form → nhập mã gửi tới email trường. Bước giữ trong state của trang; F5 thì điền lại form. */
export function RegisterPage() {
  const [draft, setDraft] = useState<RegisterInput>();
  const [signup, setSignup] = useState<PendingSignup | null>(null);

  if (signup) {
    return (
      <AuthLayout
        eyebrow="Tài khoản sinh viên"
        title="Nhập mã xác minh"
        description="Nhập mã 6 số trong email trường để hoàn tất đăng ký."
        footer={footer}
      >
        <SignupCodeForm signup={signup} onChangeEmail={() => setSignup(null)} />
      </AuthLayout>
    );
  }
  return (
    <AuthLayout
      width="wide"
      eyebrow="Tài khoản sinh viên"
      title="Tạo tài khoản UniSpace mới"
      description="Gia nhập mạng lưới học thuật và kết nối đồng đội dự án sinh viên liên trường."
      footer={footer}
    >
      <RegisterForm
        initialValues={draft}
        onCodeSent={(pending, values) => {
          setDraft(values);
          setSignup(pending);
        }}
      />
    </AuthLayout>
  );
}
