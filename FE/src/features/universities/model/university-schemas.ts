import { z } from 'zod';

export const adminUniversitySchema = z.object({
  id: z.string(),
  name: z.string(),
  emailDomains: z.array(z.string()),
  verifiedCount: z.number(),
  /** Số ngành đang mở; 0 = trường chưa mở đăng ký (BR-F14b-15). */
  majorCount: z.number(),
});
export type AdminUniversity = z.infer<typeof adminUniversitySchema>;

export const adminMajorSchema = z.object({
  id: z.string(),
  name: z.string(),
  studentCount: z.number(),
  /** Đã ẩn khỏi danh sách chọn, còn người dùng. */
  archived: z.boolean(),
});
export type AdminMajor = z.infer<typeof adminMajorSchema>;

export interface CreateUniversityInput {
  name: string;
  shortName: string;
  emailDomains: string[];
}

/** "gm.uit.edu.vn, @UIT.edu.vn\n…" → ["gm.uit.edu.vn", "uit.edu.vn"] */
export function parseDomains(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean))];
}

/** Lỗi định dạng của danh sách tên miền; trùng và email công cộng do BE kiểm tra. */
export function domainsError(domains: string[]): string | null {
  const bad = domains.find((d) => !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d));
  if (bad) return `“${bad}” không phải tên miền hợp lệ, ví dụ gm.uit.edu.vn.`;
  return domains.length > 5 ? 'Tối đa 5 tên miền.' : null;
}
