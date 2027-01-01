import { zodResolver } from '@hookform/resolvers/zod';
import { useRef, useState, type KeyboardEvent } from 'react';
import { BookOpen, FileText, Globe, HelpCircle, Lock, Search, Users } from 'lucide-react';
import { Controller, FormProvider, useForm } from 'react-hook-form';
import iconAttach from '../../../assets/figma/modal-attach.svg';
import iconClose from '../../../assets/figma/modal-close.svg';
import iconEmoji from '../../../assets/figma/modal-emoji.svg';
import iconImage from '../../../assets/figma/modal-image.svg';
import iconTagPlus from '../../../assets/figma/modal-tag-plus.svg';
import { ApiError, fileUrl, GENERIC_ERROR } from '../../../services/http-client';
import { Avatar, DialogFrame, DialogFrameTitle, EmojiPicker } from '../../../shared/ui';
import { SUPPORTED_POST_TYPES } from '../api';
import { useAttachmentUploads } from '../hooks/useAttachmentUploads';
import {
  ATTACHMENT_LIMITS,
  normalizeTag,
  POST_TYPE_LABELS,
  postFormSchema,
  type MentionCandidate,
  type Post,
  type PostFormInput,
  type PostInput,
  type PostType,
} from '../model/post-schemas';
import { currentAcademicYear, type Seeking } from '../model/recruitment-schemas';
import { useMentionAutocomplete } from '../hooks/useMentionAutocomplete';
import { fileExtension, formatFileSize } from './PostAttachments';
import { ProjectFields, SeekingFields, StudyGroupFields } from './RecruitmentFields';
import { PillSelect, type PillOption } from './PillSelect';
import styles from './PostFormModal.module.css';

const POST_TYPE_ICONS: Record<PostType, PillOption<PostType>['icon']> = {
  GENERAL: FileText,
  FIND_TEAMMATE: Users,
  FIND_PROJECT: Search,
  FIND_STUDY_GROUP: BookOpen,
  QUESTION: HelpCircle,
};

const POST_TYPE_HINTS: Record<PostType, string> = {
  GENERAL: 'Chia sẻ tài liệu, kinh nghiệm hay thông báo.',
  FIND_TEAMMATE: 'Tuyển thành viên cho đồ án: ghi tech stack, vai trò và số người cần.',
  FIND_PROJECT: 'Giới thiệu bản thân để tìm một project đang tuyển người.',
  FIND_STUDY_GROUP: 'Rủ ôn thi, học nhóm theo môn, lớp hoặc giảng viên.',
  QUESTION: 'Hỏi bài, hỏi lỗi code; mọi người trả lời trong bình luận.',
};

const POST_TYPE_OPTIONS: PillOption<PostType>[] = SUPPORTED_POST_TYPES.map((value) => ({
  value,
  label: POST_TYPE_LABELS[value],
  icon: POST_TYPE_ICONS[value],
  description: POST_TYPE_HINTS[value],
}));

function ReadOnlyTypeIcon({ type }: { type: PostType }) {
  const Icon = POST_TYPE_ICONS[type];
  return <Icon size={12} aria-hidden="true" />;
}

/** Giá trị của mục "Bảng tin" trong ô "Đăng ở" (id cộng đồng không bao giờ rỗng). */
const FEED = '';

interface PostFormModalProps {
  /** Có bài = chế độ sửa; null = tạo mới. */
  post: Post | null;
  author: { fullName: string; avatarUrl: string | null; university: string | null; universityName: string | null };
  onSubmit: (input: PostInput) => Promise<void>;
  onClose: () => void;
  /** Cộng đồng đã tham gia: hiện mục "Đăng ở" khi tạo bài. Không truyền = chỉ đăng lên bảng tin. */
  communities?: { id: string; name: string }[];
  /** Chọn sẵn cộng đồng (mở từ tab "Bài viết" của cộng đồng). */
  defaultCommunityId?: string | null;
  /** Gợi ý @ trong bài cộng đồng: chỉ thành viên (BE bỏ qua người ngoài). */
  searchCommunityMembers?: (communityId: string, query: string, signal: AbortSignal) => Promise<MentionCandidate[]>;
}

const TAG_TONES = ['accent', 'accent', 'green', 'neutral'] as const;

function seekingValues(seeking: Seeking | null): PostFormInput['seeking'] {
  if (!seeking) return { skills: [{ name: '', level: '' }], desiredRole: '', availableTime: '' };
  return {
    skills: seeking.skills.map((skill) => ({ name: skill.name, level: skill.level ?? '' })),
    desiredRole: seeking.desiredRole,
    availableTime: seeking.availableTime ?? '',
  };
}

function toFormValues(post: Post | null): PostFormInput {
  const project = post?.recruitment?.project;
  const group = post?.recruitment?.studyGroup;
  return {
    type: post?.type ?? 'FIND_TEAMMATE',
    content: post?.content ?? '',
    tags: post?.tags ?? [],
    attachmentIds: post?.attachments.map((a) => a.id) ?? [],
    mentions: post?.mentions ?? [],
    project: project
      ? { ...project, duration: project.duration ?? '' }
      : { projectName: '', techStack: [], roles: [{ role: '', count: 1 }], levels: [], duration: '' },
    studyGroup: group
      ? {
          universityId: group.universityId,
          majorId: group.majorId ?? '',
          subjectId: group.subjectId,
          newSubjectName: '',
          academicYear: group.academicYear,
          semester: group.semester,
          classBased: group.classBased,
          teacher: group.teacher ?? '',
          classCode: group.classCode ?? '',
          goal: group.goal ?? '',
          schedule: group.schedule ?? '',
          learningMode: group.learningMode,
          maxMembers: group.maxMembers,
        }
      : {
          universityId: '',
          majorId: '',
          subjectId: '',
          newSubjectName: '',
          academicYear: currentAcademicYear(),
          semester: 'HK1',
          classBased: true,
          teacher: '',
          classCode: '',
          goal: '',
          schedule: '',
          learningMode: 'ONLINE',
          maxMembers: 3,
        },
    seeking: seekingValues(post?.seeking ?? null),
  };
}

const PLACEHOLDERS: Record<PostFormInput['type'], string> = {
  GENERAL: 'bạn muốn chia sẻ điều gì?',
  QUESTION: 'bạn đang thắc mắc điều gì?',
  FIND_TEAMMATE: 'project của bạn đang cần những ai?',
  FIND_PROJECT: 'giới thiệu bản thân để nhóm tìm thấy bạn nhé.',
  FIND_STUDY_GROUP: 'nhóm học của bạn ôn môn gì, mục tiêu ra sao?',
};

/** Popup "Tạo bài viết", dùng chung cho tạo và sửa. */
export function PostFormModal({
  post,
  author,
  onSubmit,
  onClose,
  communities = [],
  defaultCommunityId = null,
  searchCommunityMembers,
}: PostFormModalProps) {
  // Cộng đồng của bài: bài đã đăng thì không đổi được; bài mới mặc định theo nơi mở popup.
  const [communityId, setCommunityId] = useState<string | null>(post ? (post.community?.id ?? post.communityId) : defaultCommunityId);
  const communityName =
    post?.community?.name ?? communities.find((c) => c.id === communityId)?.name ?? (communityId ? 'cộng đồng' : null);
  const [tagDraft, setTagDraft] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const uploads = useAttachmentUploads(post?.attachments ?? []);
  const imageInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const contentInput = useRef<HTMLTextAreaElement | null>(null);
  const form = useForm<PostFormInput, unknown, PostInput>({
    resolver: zodResolver(postFormSchema),
    defaultValues: toFormValues(post),
  });
  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    getValues,
    setValue,
    formState: { errors, isSubmitting, isSubmitted },
  } = form;
  const { ref: contentRef, ...contentField } = register('content');

  /** Thay đoạn [start, end) của nội dung bằng text, rồi đặt con trỏ ngay sau. */
  const replaceContent = (text: string, start: number, end: number) => {
    const el = contentInput.current;
    const value = getValues('content');
    setValue('content', value.slice(0, start) + text + value.slice(end), { shouldDirty: true, shouldValidate: isSubmitted });
    requestAnimationFrame(() => {
      const cursor = start + text.length;
      el?.focus();
      el?.setSelectionRange(cursor, cursor);
    });
  };

  /** Chèn emoji vào đúng vị trí con trỏ trong ô nội dung. */
  const insertEmoji = (emoji: string) => {
    const el = contentInput.current;
    const length = getValues('content').length;
    replaceContent(emoji, el?.selectionStart ?? length, el?.selectionEnd ?? length);
  };

  const mention = useMentionAutocomplete({
    textareaRef: contentInput,
    search:
      communityId && searchCommunityMembers
        ? (query: string, signal: AbortSignal) => searchCommunityMembers(communityId, query, signal)
        : undefined,
    onPick: (person, range) => {
      replaceContent(`@${person.fullName} `, range.start, range.end);
      const current = getValues('mentions') ?? [];
      if (!current.some((m) => m.id === person.id)) setValue('mentions', [...current, { id: person.id, fullName: person.fullName }]);
    },
  });

  const type = watch('type');
  const currentSubject = post?.recruitment?.studyGroup
    ? {
        subjectId: post.recruitment.studyGroup.subjectId,
        subjectName: post.recruitment.studyGroup.subjectName,
        majorId: post.recruitment.studyGroup.majorId,
      }
    : null;

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    if (uploads.isUploading) {
      setFormError('Đang tải tệp đính kèm, vui lòng đợi một chút.');
      return;
    }
    try {
      await onSubmit({ ...values, attachmentIds: uploads.attachmentIds, ...(!post && { communityId }) });
      onClose();
    } catch (error) {
      if (error instanceof ApiError) {
        // BE trả key theo đường dẫn, vd "studyGroup.teacher": trùng tên field của form.
        for (const [field, message] of Object.entries(error.fieldErrors))
          setError(field as Parameters<typeof setError>[0], { message });
        setFormError(error.message);
      } else setFormError(GENERIC_ERROR);
    }
  });

  return (
    <DialogFrame className={styles.dialog} onClose={onClose} isBusy={isSubmitting}>
      <FormProvider {...form}>
      <form className={styles.panel} onSubmit={submit} noValidate>
        <header className={styles.header}>
          <DialogFrameTitle asChild>
            <h2 id="post-form-title" className={styles.title}>
              {post ? 'Sửa bài viết' : 'Tạo bài viết'}
            </h2>
          </DialogFrameTitle>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Đóng popup" disabled={isSubmitting}>
            <img src={iconClose} alt="" />
          </button>
        </header>

        <div className={styles.body}>
          <div className={styles.author}>
            <span className={styles.avatarWrap}>
              <Avatar name={author.fullName} src={author.avatarUrl} className={styles.avatar} />
              <span className={styles.online} aria-hidden="true" />
            </span>
            <div className={styles.authorInfo}>
              <p className={styles.authorName}>
                {author.fullName}
                {author.university && <span>({author.university})</span>}
              </p>
              <div className={styles.pills}>
                {!post && communities.length > 0 ? (
                  <PillSelect
                    label="Đăng ở"
                    value={communityId ?? FEED}
                    onChange={(next) => setCommunityId(next || null)}
                    disabled={isSubmitting}
                    options={[
                      { value: FEED, label: 'Bảng tin (công khai)', icon: Globe, description: 'Mọi người đều xem được.' },
                      ...communities.map((c) => ({
                        value: c.id,
                        label: c.name,
                        icon: Lock,
                        description: `Chỉ thành viên ${c.name} xem được.`,
                      })),
                    ]}
                  />
                ) : (
                  <span className={styles.pill}>
                    {communityName ? <Lock size={12} aria-hidden="true" /> : <Globe size={12} aria-hidden="true" />}
                    {communityName ?? 'Công khai'}
                  </span>
                )}
                {post ? (
                  // Loại bài không đổi được sau khi đăng (BR-F04-07).
                  <span className={`${styles.pill} ${styles.pillType}`} aria-label={`Loại bài viết: ${POST_TYPE_LABELS[post.type]}`}>
                    <ReadOnlyTypeIcon type={post.type} />
                    {POST_TYPE_LABELS[post.type]}
                  </span>
                ) : (
                  <PillSelect
                    label="Loại bài viết"
                    tone="accent"
                    value={type}
                    onChange={(next) => setValue('type', next, { shouldDirty: true })}
                    disabled={isSubmitting}
                    options={POST_TYPE_OPTIONS}
                  />
                )}
              </div>
              {communityName && (
                <p className={styles.audienceNote}>Chỉ thành viên {communityName} xem được bài này.</p>
              )}
            </div>
          </div>

          <div className={styles.statusBlock}>
            <div className={styles.contentWrap}>
              <textarea
                className={styles.status}
                placeholder={`${author.fullName} ơi, ${PLACEHOLDERS[type]} Gõ @ để gắn thẻ bạn bè.`}
                aria-label="Nội dung bài viết"
                aria-invalid={errors.content ? true : undefined}
                aria-describedby={errors.content ? 'content-error' : undefined}
                ref={(el) => {
                  contentRef(el);
                  contentInput.current = el;
                }}
                {...contentField}
                {...mention.inputProps}
                onChange={(event) => {
                  void contentField.onChange(event);
                  mention.update();
                }}
                onSelect={mention.update}
                onKeyDown={mention.onKeyDown}
                onBlur={(event) => {
                  void contentField.onBlur(event);
                  mention.close();
                }}
              />
              {mention.menu}
            </div>
            {errors.content && (
              <p id="content-error" className={styles.fieldError}>
                {errors.content.message}
              </p>
            )}
            <Controller
              control={control}
              name="tags"
              render={({ field }) => {
                const addTag = () => {
                  const tag = tagDraft ? normalizeTag(tagDraft) : null;
                  if (tag && !field.value.includes(tag)) field.onChange([...field.value, tag]);
                  setTagDraft(null);
                };
                const onTagKey = (event: KeyboardEvent<HTMLInputElement>) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    addTag();
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    setTagDraft(null);
                  }
                };
                return (
                  <ul className={styles.tags} aria-label="Tag">
                    {field.value.map((tag, index) => (
                      <li key={tag}>
                        <button
                          type="button"
                          className={`${styles.tag} ${styles[TAG_TONES[index % TAG_TONES.length]]}`}
                          onClick={() => field.onChange(field.value.filter((item) => item !== tag))}
                          aria-label={`Bỏ tag ${tag}`}
                          title="Bấm để bỏ tag"
                        >
                          #{tag}
                        </button>
                      </li>
                    ))}
                    <li>
                      {tagDraft === null ? (
                        <button type="button" className={styles.addTag} onClick={() => setTagDraft('')}>
                          <img src={iconTagPlus} alt="" />
                          Tag
                        </button>
                      ) : (
                        <input
                          className={styles.tagInput}
                          data-escape-local=""
                          autoFocus
                          value={tagDraft}
                          onChange={(event) => setTagDraft(event.target.value)}
                          onKeyDown={onTagKey}
                          onBlur={addTag}
                          placeholder="vd: React"
                          aria-label="Tag mới, Enter để thêm"
                        />
                      )}
                    </li>
                  </ul>
                );
              }}
            />
            {errors.tags && <p className={styles.fieldError}>{errors.tags.message}</p>}
          </div>

          {uploads.items.length > 0 && (
            <ul className={styles.uploads} aria-label="Tệp đính kèm đã chọn">
              {uploads.items.map((item) => (
                <li key={item.key} className={item.kind === 'IMAGE' ? styles.uploadImage : styles.uploadFile} data-status={item.status}>
                  {item.kind === 'IMAGE' && item.previewUrl ? (
                    <img src={fileUrl(item.previewUrl)} alt={item.fileName} className={styles.uploadThumb} />
                  ) : (
                    <>
                      <span className={styles.uploadExt}>{fileExtension(item.fileName)}</span>
                      <span className={styles.uploadName}>{item.fileName}</span>
                      <span className={styles.uploadSize}>{formatFileSize(item.size)}</span>
                    </>
                  )}
                  {item.status === 'uploading' && (
                    <span className={styles.uploadState} role="status">
                      Đang tải…
                    </span>
                  )}
                  {item.status === 'error' && (
                    <span className={`${styles.uploadState} ${styles.uploadError}`} role="alert" title={item.error ?? undefined}>
                      Lỗi tải lên
                    </span>
                  )}
                  <button
                    type="button"
                    className={styles.uploadRemove}
                    onClick={() => uploads.remove(item.key)}
                    aria-label={`Gỡ ${item.fileName}`}
                    title="Gỡ"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
          {uploads.notice && (
            <p className={styles.fieldError} role="alert">
              {uploads.notice}
            </p>
          )}
          {uploads.hasErrors && (
            <p className={styles.fieldError}>Tệp bị lỗi sẽ không được đăng kèm. Hãy gỡ ra rồi chọn lại.</p>
          )}
          {errors.attachmentIds && <p className={styles.fieldError}>{errors.attachmentIds.message}</p>}

          {type === 'FIND_TEAMMATE' && <ProjectFields />}
          {type === 'FIND_STUDY_GROUP' && <StudyGroupFields current={currentSubject} isEditing={post !== null} />}
          {type === 'FIND_PROJECT' && <SeekingFields disabled={post !== null} />}

          <div className={styles.addBar}>
            <span className={styles.addTitle}>Thêm vào bài viết của bạn</span>
            <span className={styles.addTools}>
              <button
                type="button"
                className={styles.addTool}
                onClick={() => imageInput.current?.click()}
                aria-label={`Thêm ảnh (tối đa ${ATTACHMENT_LIMITS.IMAGE.max}, mỗi ảnh 5 MB)`}
                title="Thêm ảnh"
              >
                <img src={iconImage} alt="" />
              </button>
              <button
                type="button"
                className={styles.addTool}
                onClick={() => fileInput.current?.click()}
                aria-label={`Thêm tệp PDF, DOCX, PPTX, XLSX, ZIP (tối đa ${ATTACHMENT_LIMITS.FILE.max}, mỗi tệp 10 MB)`}
                title="Thêm tệp đính kèm"
              >
                <img src={iconAttach} alt="" />
              </button>
              <EmojiPicker
                onPick={insertEmoji}
                label="Chèn emoji"
                triggerClassName={styles.addTool}
                trigger={<img src={iconEmoji} alt="" />}
              />
            </span>
          </div>

          {(['IMAGE', 'FILE'] as const).map((kind) => (
            <input
              key={kind}
              ref={kind === 'IMAGE' ? imageInput : fileInput}
              type="file"
              hidden
              multiple
              accept={ATTACHMENT_LIMITS[kind].accept}
              data-testid={`attach-${kind.toLowerCase()}`}
              onChange={(event) => {
                uploads.addFiles(kind, Array.from(event.target.files ?? []));
                event.target.value = ''; // chọn lại cùng file vẫn kích hoạt onChange
              }}
            />
          ))}

          {formError && (
            <p className={styles.formError} role="alert">
              {formError}
            </p>
          )}

          <button type="submit" className={styles.submit} disabled={isSubmitting || uploads.isUploading}>
            {isSubmitting ? 'Đang lưu…' : uploads.isUploading ? 'Đang tải tệp…' : post ? 'Lưu thay đổi' : 'Đăng'}
          </button>
        </div>
      </form>
      </FormProvider>
    </DialogFrame>
  );
}
