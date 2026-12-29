import { createContext } from 'react';
import type { LoginInput, User } from './auth-schemas';

export interface AuthContextValue {
  /** Người đang đăng nhập; null nếu là khách. */
  user: User | null;
  /** true trong lúc mở trang và đang hỏi BE về danh tính; guard chờ xong mới quyết định chuyển trang. */
  isRestoring: boolean;
  /** Lý do chưa hỏi được BE khi mở trang (mất mạng, BE lỗi); null nếu đã biết rõ là khách hay người dùng. */
  restoreError: string | null;
  /** Khôi phục phiên lại từ đầu, dùng cho nút "Thử lại" khi có restoreError. */
  retryRestore: () => void;
  login: (input: LoginInput) => Promise<void>;
  /** Bước 2 của đăng ký: nhập đúng mã thì có tài khoản và đăng nhập luôn (F14b). */
  confirmSignup: (signupId: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Hỏi lại BE thông tin người dùng, ví dụ sau khi lưu hồ sơ để cập nhật profileCompleted. */
  refreshUser: () => Promise<void>;
  /** Lý do bị đăng xuất ngoài ý muốn (hết phiên, bị khóa) để trang Đăng nhập hiển thị; null nếu không có. */
  sessionNotice: string | null;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
