import { z } from 'zod';

export const sendSchoolCodeSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Vui lòng nhập email trường.').pipe(z.email('Email không đúng định dạng.')),
});

export const confirmSchoolCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, 'Mã gồm 6 chữ số.'),
});
