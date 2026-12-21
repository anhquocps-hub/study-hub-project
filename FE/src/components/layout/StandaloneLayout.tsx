import { Outlet } from 'react-router';
import { ThemeToggle } from '../../shared/ui';
import styles from './StandaloneLayout.module.css';

/** Trang không có Header chung (đăng nhập, onboarding, hồ sơ…): nút đổi theme nổi ở góc trên phải. */
export function StandaloneLayout() {
  return (
    <>
      <ThemeToggle className={styles.toggle} />
      <Outlet />
    </>
  );
}
