import { z } from 'zod';

/** Loại bài viết theo PRD mục 13. */
export const postTypeSchema = z.enum(['GENERAL', 'FIND_TEAMMATE', 'FIND_PROJECT', 'FIND_STUDY_GROUP', 'QUESTION']);
export type PostType = z.infer<typeof postTypeSchema>;

export const POST_TYPE_LABELS: Record<PostType, string> = {
  GENERAL: 'Bài viết thường',
  FIND_TEAMMATE: 'Tìm đồng đội / Project',
  FIND_PROJECT: 'Tìm project để tham gia',
  FIND_STUDY_GROUP: 'Tìm nhóm học',
  QUESTION: 'Đặt câu hỏi',
};

/** Loại bài bắt buộc khai báo môn học và mã lớp để hệ thống ghép nhóm. */
export const COURSE_REQUIRED_TYPES: PostType[] = ['FIND_TEAMMATE', 'FIND_STUDY_GROUP'];

export const attachmentSchema = z.object({
  id: z.string(),
  kind: z.enum(['IMAGE', 'FILE']),
  /** Đường dẫn tương đối với BE (vd "/files/abc.png"); mock dùng blob: URL. Hiển thị qua `fileUrl()`. */
  url: z.string(),
  fileName: z.string(),
  mimeType: z.string(),
  size: z.number(),
});
export type Attachment = z.infer<typeof attachmentSchema>;

/** Giới hạn đính kèm mỗi bài (BR-F04-04), khớp BE. */
export const ATTACHMENT_LIMITS = {
  IMAGE: { max: 4, maxBytes: 5 * 1024 * 1024, accept: 'image/jpeg,image/png,image/webp,image/gif' },
  FILE: { max: 3, maxBytes: 10 * 1024 * 1024, accept: '.pdf,.docx,.pptx,.xlsx,.zip' },
} as const;

export const postSchema = z.object({
  id: z.string(),
  type: postTypeSchema,
  author: z.object({
    id: z.string(),
    fullName: z.string(),
    avatarUrl: z.string().nullable(),
    /** Ví dụ "ĐH Sư phạm Kỹ thuật TP.HCM (HCMUTE)". */
    universityName: z.string().nullable(),
    /** Chỉ mock có; BE chưa trả. */
    cohort: z.string().nullable().default(null),
  }),
  title: z.string().nullable(),
  content: z.string(),
  tags: z.array(z.string()),
  attachments: z.array(attachmentSchema).default([]),
  communityId: z.string().nullable().default(null),
  isEdited: z.boolean().default(false),
  /** Các phần dưới là dạng hiển thị của bài tuyển; F05 sẽ chuẩn hóa theo openapi. BE hiện trả null. */
  course: z
    .object({
      subject: z.string(),
      classCode: z.string(),
      semester: z.string().nullable(),
      lecturer: z.string().nullable(),
    })
    .nullable()
    .default(null),
  /** Thông tin tuyển thành viên (FIND_TEAMMATE). */
  recruitment: z
    .object({
      courseLabel: z.string(),
      techStack: z.string(),
      roles: z.string(),
      level: z.string(),
      timeline: z.string(),
      slotsFilled: z.number(),
      slotsTotal: z.number(),
    })
    .nullable()
    .default(null),
  /** Thông tin nhóm học (FIND_STUDY_GROUP). */
  studyGroup: z.object({ schedule: z.string(), goal: z.string() }).nullable().default(null),
  /** Kỹ năng của người tìm project (FIND_PROJECT). */
  seeking: z.object({ skills: z.array(z.string()), availability: z.string() }).nullable().default(null),
  likeCount: z.number(),
  commentCount: z.number(),
  likedByMe: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Post = z.infer<typeof postSchema>;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .transform((value) => (value === '' ? null : value));

/** Dữ liệu form tạo/sửa bài viết (popup "Tạo bài viết" trong Figma). */
export const postFormSchema = z
  .object({
    type: postTypeSchema,
    content: z.string().trim().min(10, 'Nội dung cần ít nhất 10 ký tự.').max(5000, 'Nội dung tối đa 5000 ký tự.'),
    tags: z.array(z.string()).max(8, 'Tối đa 8 tag.'),
    subject: z.string().trim().max(120, 'Tối đa 120 ký tự.'),
    classCode: z.string().trim().max(30, 'Tối đa 30 ký tự.'),
    semester: optionalText(40),
    lecturer: optionalText(80),
    /** Id từ POST /uploads, theo thứ tự hiển thị. */
    attachmentIds: z.array(z.string()).default([]),
  })
  .superRefine((value, ctx) => {
    if (!COURSE_REQUIRED_TYPES.includes(value.type)) return;
    if (!value.subject) ctx.addIssue({ code: 'custom', path: ['subject'], message: 'Vui lòng nhập môn học.' });
    if (!value.classCode) ctx.addIssue({ code: 'custom', path: ['classCode'], message: 'Vui lòng nhập mã lớp.' });
  });
export type PostFormInput = z.input<typeof postFormSchema>;
export type PostInput = z.output<typeof postFormSchema>;

/** Chuẩn hóa tag người dùng gõ: bỏ #, khoảng trắng; trả null nếu không hợp lệ. */
export function normalizeTag(raw: string): string | null {
  const tag = raw.trim().replace(/^#+/, '').replace(/\s+/g, '');
  return /^[\p{L}\p{N}._+-]{1,30}$/u.test(tag) ? tag : null;
}

/** "ĐH Sư phạm Kỹ thuật TP.HCM (HCMUTE)" → "HCMUTE"; không có ngoặc thì giữ nguyên. */
export function shortUniversityName(name: string): string {
  return /\(([^()]+)\)\s*$/.exec(name)?.[1] ?? name;
}
