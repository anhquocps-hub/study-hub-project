import { z } from 'zod';

export const sendSchoolCodeSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Vui lòng nhập email trường.').pipe(z.email('Email không đúng định dạng.')),
});

export const confirmSchoolCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Mã gồm 6 chữ số.'),
});

const domainField = z
  .string()
  .trim()
  .toLowerCase()
  .transform((d) => d.replace(/^@/, ''))
  .pipe(z.string().regex(/^(?=.{3,100}$)([a-z0-9-]+\.)+[a-z]{2,}$/, 'Tên miền không hợp lệ, ví dụ gm.uit.edu.vn.'));

export const universityDomainsSchema = z.object({
  emailDomains: z.array(domainField).max(5, 'Tối đa 5 tên miền.'),
});
