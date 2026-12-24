import { z } from 'zod';

/** F14 — GET /me/school-verification và kết quả gửi mã / nhập mã. */
export const schoolVerificationSchema = z.object({
  status: z.enum(['NONE', 'PENDING', 'VERIFIED']),
  university: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** Tên miền email trường, ví dụ ["gm.uit.edu.vn"]; rỗng = trường chưa hỗ trợ. */
  domains: z.array(z.string()),
  supported: z.boolean(),
  /** Email đã che, ví dụ "a***@gm.uit.edu.vn". */
  email: z.string().nullable(),
  verifiedAt: z.string().nullable(),
  codeExpiresAt: z.string().nullable(),
  resendAvailableAt: z.string().nullable(),
});
export type SchoolVerification = z.infer<typeof schoolVerificationSchema>;

export const adminUniversitySchema = z.object({
  id: z.string(),
  name: z.string(),
  emailDomains: z.array(z.string()),
  verifiedCount: z.number(),
});
export type AdminUniversity = z.infer<typeof adminUniversitySchema>;

/** Email trường: đúng một trong các tên miền, không nhận tên miền con (BR-F14-02). */
export function schoolEmailError(email: string, domains: string[]): string | null {
  const value = email.trim().toLowerCase();
  if (!value) return 'Vui lòng nhập email trường.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'Email không đúng định dạng.';
  const domain = value.slice(value.lastIndexOf('@') + 1);
  if (!domains.includes(domain)) return `Dùng email trường có đuôi ${domains.map((d) => `@${d}`).join(', ')}.`;
  return null;
}

/** Đường dẫn trang xác minh; `next` là trang quay lại sau khi xác minh xong. */
export function schoolVerificationPath(next?: string): string {
  return next ? `/profile/verify-school?next=${encodeURIComponent(next)}` : '/profile/verify-school';
}
