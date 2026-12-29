import { z } from 'zod';

const domainField = z
  .string()
  .trim()
  .toLowerCase()
  .transform((d) => d.replace(/^@/, ''))
  .pipe(z.string().regex(/^(?=.{3,100}$)([a-z0-9-]+\.)+[a-z]{2,}$/, 'Tên miền không hợp lệ, ví dụ gm.uit.edu.vn.'));

const domainList = z
  .array(domainField)
  .max(5, 'Tối đa 5 tên miền.')
  .transform((domains) => [...new Set(domains)]);

export const universityDomainsSchema = z.object({ emailDomains: domainList });

/** BR-F14b-12: thêm trường, không có ngành. */
export const createUniversitySchema = z.object({
  name: z.string().trim().min(5, 'Tên trường cần ít nhất 5 ký tự.').max(120, 'Tên trường tối đa 120 ký tự.'),
  shortName: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{2,12}$/, 'Tên viết tắt gồm 2–12 chữ cái không dấu hoặc số, ví dụ UIT.'),
  emailDomains: domainList.refine((d) => d.length > 0, 'Cần ít nhất một tên miền email.'),
});
export type CreateUniversityDto = z.infer<typeof createUniversitySchema>;

export const majorNameSchema = z.object({
  name: z
    .string()
    .trim()
    .transform((v) => v.replace(/\s+/g, ' '))
    .pipe(z.string().min(2, 'Tên ngành cần ít nhất 2 ký tự.').max(80, 'Tên ngành tối đa 80 ký tự.')),
});
