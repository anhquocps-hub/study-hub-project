import { ApiError, request } from '../../../services/http-client';
import { userSchema, type LoginInput, type RegisterInput, type User } from '../model/auth-schemas';

export async function login(input: LoginInput): Promise<User> {
  const data = await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: input.email, password: input.password }),
  });
  return userSchema.parse(data);
}

export async function register(input: RegisterInput): Promise<User> {
  // Không gửi confirmPassword: ô đó chỉ để người dùng tự kiểm tra lại.
  const data = await request('/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      fullName: input.fullName,
      email: input.email,
      password: input.password,
      universityId: input.universityId,
      studentId: input.studentId === '' ? null : input.studentId,
      acceptTerms: input.acceptTerms,
    }),
  });
  return userSchema.parse(data);
}

export async function logout(): Promise<void> {
  await request('/auth/logout', { method: 'POST' });
}

/** Định danh bằng cookie phiên hiện tại; trả null nếu chưa đăng nhập. */
export async function getMe(): Promise<User | null> {
  try {
    return userSchema.parse(await request('/auth/me'));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/**
 * Gửi yêu cầu đặt lại mật khẩu. BE luôn trả cùng một thông báo dù email có tồn tại hay không (chống dò email),
 * nên FE không cần đọc body.
 */
export async function requestPasswordReset(email: string): Promise<void> {
  await request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });
}

/** Đổi mã OTP 6 số lấy mã đặt lại mật khẩu (hiệu lực 10 phút). Sai hoặc hết hạn thì BE trả 400. */
export async function verifyResetOtp(email: string, otp: string): Promise<string> {
  const data = (await request('/auth/verify-reset-otp', {
    method: 'POST',
    body: JSON.stringify({ email, otp }),
  })) as { resetToken: string };
  return data.resetToken;
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await request('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, newPassword }) });
}
