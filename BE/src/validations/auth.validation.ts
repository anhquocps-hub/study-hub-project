import { z } from 'zod';

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Vui lòng nhập email.')
  .pipe(z.string().email('Email không đúng định dạng.'));

const passwordField = z
  .string()
  .min(8, 'Mật khẩu cần ít nhất 8 ký tự.')
  .max(72, 'Mật khẩu tối đa 72 ký tự.')
  .regex(/\p{L}/u, 'Mật khẩu cần có chữ cái.')
  .regex(/\d/, 'Mật khẩu cần có chữ số.');

const studentIdField = z
  .string()
  .trim()
  .max(20, 'MSSV tối đa 20 ký tự.')
  .regex(/^[A-Za-z0-9]*$/, 'MSSV chỉ gồm chữ không dấu và số.')
  .transform((val) => val || null)
  .nullable()
  .optional();

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Họ tên cần ít nhất 2 ký tự.').max(50, 'Họ tên tối đa 50 ký tự.'),
  email: emailField,
  password: passwordField,
  studentId: studentIdField,
  acceptTerms: z.boolean().refine((val) => val === true, 'Bạn cần đồng ý với điều khoản để tạo tài khoản.'),
});

export type RegisterDto = z.infer<typeof registerSchema>;

const signupIdField = z.string().regex(/^[a-f0-9]{64}$/, 'Mã đăng ký không hợp lệ.');

export const resendSignupSchema = z.object({ signupId: signupIdField });

export const confirmSignupSchema = z.object({
  signupId: signupIdField,
  code: z.string().trim().regex(/^\d{6}$/, 'Mã gồm 6 chữ số.'),
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Vui lòng nhập mật khẩu.'),
});

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export const verifyResetOtpSchema = z.object({
  email: emailField,
  otp: z.string().regex(/^\d{6}$/, 'Mã OTP phải gồm 6 chữ số.'),
});

export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/i, 'Mã xác nhận không hợp lệ.'),
  newPassword: passwordField,
});
