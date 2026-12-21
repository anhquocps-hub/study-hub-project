import { z } from 'zod';

/** Chuỗi tùy chọn: rỗng / thiếu → null. */
const optionalText = (max: number, message: string) =>
  z
    .string()
    .trim()
    .max(max, message)
    .nullable()
    .optional()
    .transform((v) => (v ? v : null));

/** BR-F05-09: bỏ khoảng trắng thừa, không trùng (không phân biệt hoa thường), giữ cách viết lần đầu. */
function dedupeBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item).toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export const skillLevelField = z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']);

const techStackField = z
  .array(z.string().trim().min(1, 'Tên công nghệ không được trống.').max(30, 'Mỗi công nghệ tối đa 30 ký tự.'))
  .min(1, 'Cần ít nhất 1 công nghệ.')
  .max(10, 'Tối đa 10 công nghệ.')
  .transform((items) => dedupeBy(items.map((s) => s.replace(/\s+/g, ' ')), (s) => s));

const rolesField = z
  .array(
    z.object({
      role: z.string().trim().min(1, 'Tên vai trò không được trống.').max(30, 'Tên vai trò tối đa 30 ký tự.'),
      count: z.number().int().min(1, 'Mỗi vai trò cần ít nhất 1 người.').max(10, 'Mỗi vai trò tối đa 10 người.'),
    }),
  )
  .min(1, 'Cần ít nhất 1 vai trò.')
  .max(5, 'Tối đa 5 vai trò.')
  .refine((roles) => roles.reduce((sum, r) => sum + r.count, 0) <= 20, 'Tổng số người cần tuyển tối đa 20.');

/** 5.1 Find Teammate. `maxMembers` = tổng `count` của các vai trò (BR-F05-02). */
export const projectInputSchema = z.object({
  projectName: z.string().trim().min(3, 'Tên project cần từ 3 đến 100 ký tự.').max(100, 'Tên project cần từ 3 đến 100 ký tự.'),
  techStack: techStackField,
  roles: rolesField,
  levels: z
    .array(skillLevelField)
    .default([])
    .transform((levels) => [...new Set(levels)]),
  duration: optionalText(50, 'Thời lượng tối đa 50 ký tự.'),
});

/** BR-F05-08: "2026-2027", năm sau hơn năm trước đúng 1. */
const academicYearField = z
  .string()
  .trim()
  .refine((v) => {
    const m = /^(\d{4})-(\d{4})$/.exec(v);
    return m !== null && Number(m[2]) === Number(m[1]) + 1;
  }, 'Năm học có dạng 2026-2027 (năm sau hơn năm trước 1).');

/** 5.2 Find Study Group. */
export const studyGroupInputSchema = z
  .object({
    universityId: z.string().trim().min(1, 'Vui lòng chọn trường.'),
    majorId: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => v || null),
    subjectId: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => v || null),
    newSubjectName: z
      .string()
      .trim()
      .nullable()
      .optional()
      .transform((v) => v || null)
      .refine((v) => v === null || (v.length >= 2 && v.length <= 100), 'Tên môn cần từ 2 đến 100 ký tự.'),
    academicYear: academicYearField,
    semester: z.enum(['HK1', 'HK2', 'HE'], 'Học kỳ là HK1, HK2 hoặc HE.'),
    classBased: z.boolean().default(true),
    teacher: optionalText(100, 'Tên giảng viên tối đa 100 ký tự.'),
    classCode: optionalText(20, 'Mã lớp tối đa 20 ký tự.'),
    goal: optionalText(200, 'Mục tiêu tối đa 200 ký tự.'),
    schedule: optionalText(200, 'Lịch học tối đa 200 ký tự.'),
    learningMode: z.enum(['ONLINE', 'OFFLINE', 'HYBRID']).default('ONLINE'),
    maxMembers: z.number().int().min(1, 'Cần tuyển ít nhất 1 bạn.').max(20, 'Tối đa 20 bạn.'),
  })
  .superRefine((v, ctx) => {
    if (Boolean(v.subjectId) === Boolean(v.newSubjectName)) {
      ctx.addIssue({ code: 'custom', path: ['subjectId'], message: 'Chọn một môn trong danh sách hoặc nhập tên môn mới.' });
    }
    // BR-F05-10
    if (v.classBased) {
      if (!v.teacher || v.teacher.length < 2) {
        ctx.addIssue({ code: 'custom', path: ['teacher'], message: 'Nhóm theo lớp cần tên giảng viên (2–100 ký tự).' });
      }
      if (!v.classCode || v.classCode.length < 2) {
        ctx.addIssue({ code: 'custom', path: ['classCode'], message: 'Nhóm theo lớp cần mã lớp (2–20 ký tự).' });
      }
    } else {
      if (v.teacher) ctx.addIssue({ code: 'custom', path: ['teacher'], message: 'Bỏ trống giảng viên khi không theo lớp cụ thể.' });
      if (v.classCode) ctx.addIssue({ code: 'custom', path: ['classCode'], message: 'Bỏ trống mã lớp khi không theo lớp cụ thể.' });
    }
  });

/** 5.3 Find Project. */
export const seekingInputSchema = z.object({
  skills: z
    .array(
      z.object({
        name: z.string().trim().min(1, 'Tên kỹ năng không được trống.').max(30, 'Mỗi kỹ năng tối đa 30 ký tự.'),
        level: skillLevelField.optional(),
      }),
    )
    .min(1, 'Cần ít nhất 1 kỹ năng.')
    .max(10, 'Tối đa 10 kỹ năng.')
    .transform((skills) => dedupeBy(skills, (s) => s.name)),
  desiredRole: z.string().trim().min(1, 'Vui lòng nhập vai trò mong muốn.').max(30, 'Vai trò tối đa 30 ký tự.'),
  availableTime: optionalText(100, 'Thời gian tối đa 100 ký tự.'),
});

/** Gửi đúng một phần, khớp loại bài. */
export const updateRecruitmentSchema = z
  .object({ project: projectInputSchema.optional(), studyGroup: studyGroupInputSchema.optional() })
  .refine((v) => Boolean(v.project) !== Boolean(v.studyGroup), 'Gửi đúng một trong hai: project hoặc studyGroup.');

export type ProjectInput = z.output<typeof projectInputSchema>;
export type StudyGroupInput = z.output<typeof studyGroupInputSchema>;
export type SeekingInput = z.output<typeof seekingInputSchema>;
export type UpdateRecruitmentDto = z.output<typeof updateRecruitmentSchema>;
