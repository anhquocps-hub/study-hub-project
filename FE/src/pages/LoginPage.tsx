import { Link } from 'react-router';
import { AuthLayout, LoginForm, useAuth } from '../features/auth';
import { isMockApi } from '../shared/lib/api-mode';
import { Alert, IconArrowRight } from '../shared/ui';
import styles from './AuthPage.module.css';

const showMockNote = isMockApi('auth');

export function LoginPage() {
  const { sessionNotice } = useAuth();
  return (
    <AuthLayout
      eyebrow="Cổng truy cập sinh viên"
      title="Đăng nhập tài khoản"
      description="Dùng email bạn đã đăng ký UniSpace."
      footer={
        <>
          <span>Chưa có tài khoản UniSpace?</span>
          <Link to="/register">
            Đăng ký ngay <IconArrowRight size={16} />
          </Link>
        </>
      }
    >
      {sessionNotice && <Alert>{sessionNotice}</Alert>}
      {showMockNote && (
        <p className={styles.mockNote}>Chế độ mock: demo@unispace.vn (sinh viên) hoặc admin@unispace.vn (quản trị), mật khẩu demo1234</p>
      )}
      <LoginForm />
    </AuthLayout>
  );
}
