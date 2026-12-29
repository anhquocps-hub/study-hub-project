import { z } from 'zod';

export const MAX_SUBJECTS = 12;

export const listSubjectsQuery = z.object({
  universityId: z.string().trim().min(1, 'Vui lòng chọn trường.'),
  majorId: z.string().trim().min(1, 'Vui lòng chọn ngành.'),
});

/** Bước onboarding: ngành và các môn đang học; trường lấy theo email lúc đăng ký (BR-F14b-11). Giống academicFormSchema của FE. */
export const saveAcademicSchema = z.object({
  majorId: z.string().trim().min(1, 'Vui lòng chọn ngành.'),
  subjectIds: z
    .array(z.string().min(1))
    .max(MAX_SUBJECTS, `Chọn tối đa ${MAX_SUBJECTS} môn.`)
    .default([])
    .transform((ids) => [...new Set(ids)]),
});

export type SaveAcademicDto = z.infer<typeof saveAcademicSchema>;
