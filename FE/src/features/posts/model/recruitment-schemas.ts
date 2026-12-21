import { z } from 'zod';

// ---------- Dữ liệu BE trả về (openapi.yaml: Recruitment, ProjectSeeking) ----------

export const skillLevelSchema = z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']);
export type SkillLevel = z.infer<typeof skillLevelSchema>;

export const semesterSchema = z.enum(['HK1', 'HK2', 'HE']);
export type Semester = z.infer<typeof semesterSchema>;

export const learningModeSchema = z.enum(['ONLINE', 'OFFLINE', 'HYBRID']);
export type LearningMode = z.infer<typeof learningModeSchema>;

export const recruitmentStatusSchema = z.enum(['RECRUITING', 'FULL', 'CLOSED']);
export type RecruitmentStatus = z.infer<typeof recruitmentStatusSchema>;

export const SKILL_LEVEL_LABELS: Record<SkillLevel, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
};
export const SEMESTER_LABELS: Record<Semester, string> = { HK1: 'HK1', HK2: 'HK2', HE: 'Học kỳ hè' };
export const LEARNING_MODE_LABELS: Record<LearningMode, string> = {
  ONLINE: 'Online',
  OFFLINE: 'Offline',
  HYBRID: 'Kết hợp',
};
export const joinRequestStatusSchema = z.enum(['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED']);
export type JoinRequestStatus = z.infer<typeof joinRequestStatusSchema>;

export const invitationStatusSchema = z.enum(['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED']);
export type InvitationStatus = z.infer<typeof invitationStatusSchema>;

export const RECRUITMENT_STATUS_LABELS: Record<RecruitmentStatus, string> = {
  RECRUITING: 'Đang tuyển',
  FULL: 'Đã đủ người',
  CLOSED: 'Đã đóng',
};

export const roleNeedSchema = z.object({ role: z.string(), count: z.number() });

export const projectRequirementSchema = z.object({
  projectName: z.string(),
  techStack: z.array(z.string()),
  roles: z.array(roleNeedSchema),
  levels: z.array(skillLevelSchema),
  duration: z.string().nullable(),
});

export const studyGroupDetailSchema = z.object({
  universityId: z.string(),
  universityName: z.string(),
  majorId: z.string().nullable(),
  majorName: z.string().nullable(),
  subjectId: z.string(),
  subjectName: z.string(),
  academicYear: z.string(),
  semester: semesterSchema,
  classBased: z.boolean(),
  teacher: z.string().nullable(),
  classCode: z.string().nullable(),
  goal: z.string().nullable(),
  schedule: z.string().nullable(),
  learningMode: learningModeSchema,
  maxMembers: z.number(),
});
export type StudyGroupDetail = z.infer<typeof studyGroupDetailSchema>;

export const recruitmentSchema = z.object({
  id: z.string(),
  kind: z.enum(['PROJECT', 'STUDY_GROUP']),
  status: recruitmentStatusSchema,
  /** Số chỗ cần tuyển, không tính owner. */
  maxMembers: z.number(),
  /** Số thành viên đang có, không tính owner. */
  acceptedCount: z.number(),
  project: projectRequirementSchema.nullable(),
  studyGroup: studyGroupDetailSchema.nullable(),
  spaceId: z.string().nullable(),
  viewer: z.object({
    isOwner: z.boolean(),
    isMember: z.boolean(),
    joinRequestStatus: joinRequestStatusSchema.nullable(),
    invitationId: z.string().nullable(),
    invitationStatus: invitationStatusSchema.nullable(),
  }),
  /** Chỉ chủ bài nhận được: số yêu cầu đang chờ duyệt. */
  pendingRequestCount: z.number().nullable().default(null),
});
export type Recruitment = z.infer<typeof recruitmentSchema>;

export const seekingSchema = z.object({
  skills: z.array(z.object({ name: z.string(), level: skillLevelSchema.optional() })),
  desiredRole: z.string(),
  availableTime: z.string().nullable(),
});
export type Seeking = z.infer<typeof seekingSchema>;

/** BR-F05-12: thẻ bài hiện số người có cộng owner. */
export function memberProgress(r: Pick<Recruitment, 'acceptedCount' | 'maxMembers'>) {
  const current = r.acceptedCount + 1;
  const total = r.maxMembers + 1;
  return { current, total, percent: Math.round((current / total) * 100) };
}

/** Năm học đang diễn ra: từ tháng 8 tính là năm học mới. */
export function currentAcademicYear(now = new Date()): string {
  const start = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}-${start + 1}`;
}

// ---------- Form: từng phần theo loại bài, khớp validation của BE ----------

const trimmed = (max: number, message: string) => z.string().trim().max(max, message);

export const projectFormSchema = z.object({
  projectName: z.string().trim().min(3, 'Tên project cần từ 3 đến 100 ký tự.').max(100, 'Tên project cần từ 3 đến 100 ký tự.'),
  techStack: z.array(z.string()).min(1, 'Cần ít nhất 1 công nghệ.').max(10, 'Tối đa 10 công nghệ.'),
  roles: z
    .array(
      z.object({
        role: z.string().trim().min(1, 'Nhập tên vai trò.').max(30, 'Tối đa 30 ký tự.'),
        count: z.number('Nhập số người.').int().min(1, 'Ít nhất 1.').max(10, 'Tối đa 10.'),
      }),
    )
    .min(1, 'Cần ít nhất 1 vai trò.')
    .max(5, 'Tối đa 5 vai trò.')
    .refine((roles) => roles.reduce((sum, r) => sum + (r.count || 0), 0) <= 20, 'Tổng số người cần tuyển tối đa 20.'),
  levels: z.array(skillLevelSchema),
  duration: trimmed(50, 'Tối đa 50 ký tự.'),
});

export const studyGroupFormSchema = z
  .object({
    universityId: z.string().min(1, 'Vui lòng chọn trường.'),
    majorId: z.string(),
    /** '' = chưa chọn; NEW_SUBJECT = nhập môn mới. */
    subjectId: z.string(),
    newSubjectName: z.string().trim(),
    academicYear: z
      .string()
      .trim()
      .refine((v) => {
        const m = /^(\d{4})-(\d{4})$/.exec(v);
        return m !== null && Number(m[2]) === Number(m[1]) + 1;
      }, 'Năm học có dạng 2026-2027.'),
    semester: semesterSchema,
    classBased: z.boolean(),
    teacher: trimmed(100, 'Tối đa 100 ký tự.'),
    classCode: trimmed(20, 'Tối đa 20 ký tự.'),
    goal: trimmed(200, 'Tối đa 200 ký tự.'),
    schedule: trimmed(200, 'Tối đa 200 ký tự.'),
    learningMode: learningModeSchema,
    maxMembers: z.number('Nhập số người.').int().min(1, 'Ít nhất 1 bạn.').max(20, 'Tối đa 20 bạn.'),
  })
  .superRefine((v, ctx) => {
    if (v.subjectId === NEW_SUBJECT ? v.newSubjectName.length < 2 : !v.subjectId) {
      const path = v.subjectId === NEW_SUBJECT ? 'newSubjectName' : 'subjectId';
      ctx.addIssue({ code: 'custom', path: [path], message: v.subjectId === NEW_SUBJECT ? 'Tên môn cần ít nhất 2 ký tự.' : 'Vui lòng chọn môn học.' });
    }
    if (v.classBased && v.teacher.length < 2) ctx.addIssue({ code: 'custom', path: ['teacher'], message: 'Nhập tên giảng viên.' });
    if (v.classBased && v.classCode.length < 2) ctx.addIssue({ code: 'custom', path: ['classCode'], message: 'Nhập mã lớp.' });
  });

export const seekingFormSchema = z.object({
  skills: z
    .array(z.object({ name: z.string().trim().min(1, 'Nhập tên kỹ năng.').max(30, 'Tối đa 30 ký tự.'), level: z.union([skillLevelSchema, z.literal('')]) }))
    .min(1, 'Cần ít nhất 1 kỹ năng.')
    .max(10, 'Tối đa 10 kỹ năng.'),
  desiredRole: z.string().trim().min(1, 'Nhập vai trò mong muốn.').max(30, 'Tối đa 30 ký tự.'),
  availableTime: trimmed(100, 'Tối đa 100 ký tự.'),
});

/** Giá trị đặc biệt của ô chọn môn: "Môn khác (nhập tên)". */
export const NEW_SUBJECT = '__new__';

export type ProjectForm = z.input<typeof projectFormSchema>;
export type StudyGroupForm = z.input<typeof studyGroupFormSchema>;
export type SeekingForm = z.input<typeof seekingFormSchema>;

const orNull = (v: string) => (v ? v : null);

/** Dữ liệu gửi BE (openapi: ProjectRequirementInput / StudyGroupInput / ProjectSeekingInput). */
export function toProjectInput(v: ProjectForm) {
  return { ...v, projectName: v.projectName.trim(), duration: orNull(v.duration.trim()) };
}

export function toStudyGroupInput(v: StudyGroupForm) {
  const isNew = v.subjectId === NEW_SUBJECT;
  return {
    universityId: v.universityId,
    majorId: orNull(v.majorId),
    subjectId: isNew ? null : v.subjectId,
    newSubjectName: isNew ? v.newSubjectName.trim() : null,
    academicYear: v.academicYear.trim(),
    semester: v.semester,
    classBased: v.classBased,
    teacher: v.classBased ? v.teacher.trim() : null,
    classCode: v.classBased ? v.classCode.trim() : null,
    goal: orNull(v.goal.trim()),
    schedule: orNull(v.schedule.trim()),
    learningMode: v.learningMode,
    maxMembers: v.maxMembers,
  };
}

export function toSeekingInput(v: SeekingForm) {
  return {
    skills: v.skills.map((s) => ({ name: s.name.trim(), ...(s.level ? { level: s.level } : {}) })),
    desiredRole: v.desiredRole.trim(),
    availableTime: orNull(v.availableTime.trim()),
  };
}

export type ProjectInput = ReturnType<typeof toProjectInput>;
export type StudyGroupInput = ReturnType<typeof toStudyGroupInput>;
export type SeekingInput = ReturnType<typeof toSeekingInput>;
