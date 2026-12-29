import { z } from 'zod';

export const universitySchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Đuôi email đăng ký được, chỉ có trong danh sách trường. Rỗng khi trường chưa mở đăng ký (F14b). */
  emailDomains: z.array(z.string()).optional(),
});
export type University = z.infer<typeof universitySchema>;

/** Trường có đuôi email trùng đúng phần sau `@` (BR-F14b-01). */
export function universityOfEmail(email: string, universities: University[]): University | undefined {
  const domain = email.slice(email.lastIndexOf('@') + 1).trim().toLowerCase();
  return universities.find((university) => university.emailDomains?.includes(domain));
}

export const universityListSchema = z.array(universitySchema);

export const majorSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Ngành cũ, đã ẩn khỏi danh sách chọn; chỉ có khi xin kèm ngành cũ (F14b). */
  archived: z.boolean().optional(),
});
export type Major = z.infer<typeof majorSchema>;

export const majorListSchema = z.array(majorSchema);

/** Ngành chọn được trong form: ngành đang mở, cộng ngành cũ mà hồ sơ hoặc bài đang dùng (BR-F14b-19, 21). */
export function selectableMajors(majors: Major[], currentId?: string | null): Major[] {
  return majors.filter((major) => !major.archived || major.id === currentId);
}

/** "Hệ thống thông tin (cũ)" */
export const majorLabel = (major: Major) => (major.archived ? `${major.name} (cũ)` : major.name);

export const subjectSchema = z.object({
  id: z.string(),
  /** Mã học phần, ví dụ "IT204". Môn do người dùng tạo có thể chưa có mã. */
  code: z.string().nullable(),
  name: z.string(),
  credits: z.number().nullable(),
});
export type Subject = z.infer<typeof subjectSchema>;

export const subjectListSchema = z.array(subjectSchema);

/** Trường, ngành và các môn đang học của người dùng (bước onboarding). */
export const myAcademicSchema = z.object({
  universityId: z.string().nullable(),
  majorId: z.string().nullable(),
  subjectIds: z.array(z.string()),
});
export type MyAcademic = z.infer<typeof myAcademicSchema>;

export const MAX_SUBJECTS = 12;

export const academicFormSchema = z.object({
  universityId: z.string().min(1, 'Vui lòng chọn trường.'),
  majorId: z.string().min(1, 'Vui lòng chọn ngành.'),
  subjectIds: z.array(z.string()).max(MAX_SUBJECTS, `Chọn tối đa ${MAX_SUBJECTS} môn.`),
});
export type AcademicFormValues = z.infer<typeof academicFormSchema>;
