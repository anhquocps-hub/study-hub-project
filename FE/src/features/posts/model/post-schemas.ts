import { z } from 'zod';
import {
  projectFormSchema,
  recruitmentSchema,
  seekingFormSchema,
  seekingSchema,
  studyGroupFormSchema,
  toProjectInput,
  toSeekingInput,
  toStudyGroupInput,
  type ProjectForm,
  type ProjectInput,
  type SeekingForm,
  type SeekingInput,
  type StudyGroupForm,
  type StudyGroupInput,
} from './recruitment-schemas';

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

/** Bài tuyển: có trạng thái và tiến độ thành viên (BR-F05-01). */
export const RECRUITMENT_TYPES: PostType[] = ['FIND_TEAMMATE', 'FIND_STUDY_GROUP'];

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

/** Người được gắn thẻ (@tên) trong bài. */
export const mentionSchema = z.object({ id: z.string(), fullName: z.string() });
export type Mention = z.infer<typeof mentionSchema>;

/** Kết quả GET /users/search: gợi ý khi gõ @ trong ô nội dung. */
export const mentionCandidateSchema = z.object({
  id: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullable(),
  universityName: z.string().nullable(),
});
export type MentionCandidate = z.infer<typeof mentionCandidateSchema>;

/** Chỉ giữ người mà "@Tên" vẫn còn trong nội dung (người dùng có thể đã xóa chữ sau khi chọn). */
export function activeMentions(content: string, mentions: Mention[]): Mention[] {
  const seen = new Set<string>();
  return mentions.filter((m) => content.includes(`@${m.fullName}`) && !seen.has(m.id) && seen.add(m.id));
}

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
  /** Cộng đồng chứa bài: chỉ thành viên xem được (BR-F03-12). null = bài trên bảng tin. */
  community: z.object({ id: z.string(), name: z.string() }).nullable().default(null),
  isEdited: z.boolean().default(false),
  /** Có với FIND_TEAMMATE, FIND_STUDY_GROUP (F05). */
  recruitment: recruitmentSchema.nullable().default(null),
  /** Có với FIND_PROJECT (F05). */
  seeking: seekingSchema.nullable().default(null),
  mentions: z.array(mentionSchema).default([]),
  likeCount: z.number(),
  commentCount: z.number(),
  likedByMe: z.boolean(),
  /** Người xem đã lưu bài này (trang "Đã lưu"). */
  savedByMe: z.boolean().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Post = z.infer<typeof postSchema>;

/** Nơi gửi bài khi chia sẻ: không gian nhóm đang tham gia (GET /me/spaces) và bạn bè (GET /me/friends). */
export const shareTargetsSchema = z.object({
  spaces: z.array(z.object({ id: z.string(), name: z.string() })),
  friends: z.array(
    z.object({ id: z.string(), fullName: z.string(), avatarUrl: z.string().nullable(), universityName: z.string().nullable() }),
  ),
});
export type ShareTargets = z.infer<typeof shareTargetsSchema>;

/** Lỗi khi mở bài của cộng đồng chưa tham gia (403 COMMUNITY_MEMBERS_ONLY): cộng đồng để mời tham gia. */
export function lockedCommunityOf(error: unknown): { id: string; name: string } | null {
  if (typeof error !== 'object' || error === null) return null;
  const { code, details } = error as { code?: unknown; details?: { community?: { id?: unknown; name?: unknown } } };
  const community = details?.community;
  if (code !== 'COMMUNITY_MEMBERS_ONLY' || typeof community?.id !== 'string' || typeof community.name !== 'string') return null;
  return { id: community.id, name: community.name };
}

/** Phần riêng theo loại bài: loại nào kiểm tra phần đó (khớp BE). */
const SECTION_FOR = {
  FIND_TEAMMATE: ['project', projectFormSchema],
  FIND_STUDY_GROUP: ['studyGroup', studyGroupFormSchema],
  FIND_PROJECT: ['seeking', seekingFormSchema],
} as const;

/** Dữ liệu form tạo/sửa bài viết (popup "Tạo bài viết" trong Figma). Form giữ cả 3 phần để đổi loại không mất dữ liệu đã nhập. */
export const postFormSchema = z
  .object({
    type: postTypeSchema,
    content: z.string().trim().min(10, 'Nội dung cần ít nhất 10 ký tự.').max(5000, 'Nội dung tối đa 5000 ký tự.'),
    tags: z.array(z.string()).max(8, 'Tối đa 8 tag.'),
    /** Id từ POST /uploads, theo thứ tự hiển thị. */
    attachmentIds: z.array(z.string()).default([]),
    project: z.custom<ProjectForm>(),
    studyGroup: z.custom<StudyGroupForm>(),
    seeking: z.custom<SeekingForm>(),
    /** Người đã chọn từ gợi ý @; khi gửi chỉ giữ người còn tên trong nội dung. */
    mentions: z.array(mentionSchema).default([]),
  })
  .superRefine((value, ctx) => {
    const section = SECTION_FOR[value.type as keyof typeof SECTION_FOR];
    if (!section) return;
    const [field, schema] = section;
    const result = schema.safeParse(value[field]);
    if (result.success) return;
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: 'custom', path: [field, ...issue.path], message: issue.message });
    }
  })
  .transform(({ type, content, tags, attachmentIds, project, studyGroup, seeking, mentions }) => ({
    type,
    content,
    tags,
    attachmentIds,
    mentionIds: activeMentions(content, mentions).map((m) => m.id),
    ...(type === 'FIND_TEAMMATE' && { project: toProjectInput(project) }),
    ...(type === 'FIND_STUDY_GROUP' && { studyGroup: toStudyGroupInput(studyGroup) }),
    ...(type === 'FIND_PROJECT' && { seeking: toSeekingInput(seeking) }),
  }));
export type PostFormInput = z.input<typeof postFormSchema>;
/** Body gửi POST /posts (openapi: CreatePostRequest). */
export interface PostInput {
  type: PostType;
  content: string;
  tags: string[];
  attachmentIds: string[];
  mentionIds: string[];
  /** Đăng vào cộng đồng (chỉ khi tạo); null / bỏ trống = bảng tin. */
  communityId?: string | null;
  project?: ProjectInput;
  studyGroup?: StudyGroupInput;
  seeking?: SeekingInput;
}

/** Chuẩn hóa tag người dùng gõ: bỏ #, khoảng trắng; trả null nếu không hợp lệ. */
export function normalizeTag(raw: string): string | null {
  const tag = raw.trim().replace(/^#+/, '').replace(/\s+/g, '');
  return /^[\p{L}\p{N}._+-]{1,30}$/u.test(tag) ? tag : null;
}

/** "ĐH Sư phạm Kỹ thuật TP.HCM (HCMUTE)" → "HCMUTE"; không có ngoặc thì giữ nguyên. */
export function shortUniversityName(name: string): string {
  return /\(([^()]+)\)\s*$/.exec(name)?.[1] ?? name;
}
