import { Bookmark, Lock } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router";
import iconClock from "../../../assets/figma/post-clock.svg";
import iconComment from "../../../assets/figma/post-comment.svg";
import iconCourse from "../../../assets/figma/post-course.svg";
import iconGoal from "../../../assets/figma/post-goal.svg";
import iconLevel from "../../../assets/figma/post-level.svg";
import iconLike from "../../../assets/figma/post-like.svg";
import iconRoles from "../../../assets/figma/post-roles.svg";
import iconShare from "../../../assets/figma/post-share.svg";
import iconStack from "../../../assets/figma/post-stack.svg";
import iconSubject from "../../../assets/figma/post-subject.svg";
import iconTimeline from "../../../assets/figma/post-timeline.svg";
import { getErrorMessage } from "../../../services/http-client";
import {
  Avatar,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconMoreHorizontal,
  toast,
} from "../../../shared/ui";
import { ReportDialog } from "../../reports";
import { postsApi } from "../api";
import { SharePostDialog } from "./SharePostDialog";
import { shortUniversityName, type Post } from "../model/post-schemas";
import {
  LEARNING_MODE_LABELS,
  memberProgress,
  RECRUITMENT_STATUS_LABELS,
  SEMESTER_LABELS,
  SKILL_LEVEL_LABELS,
  type Recruitment,
} from "../model/recruitment-schemas";
import { formatFullDate, timeAgo } from "../utils/time-ago";
import { InviteButton } from "./InviteDialog";
import { JoinAction } from "./JoinAction";
import type { CommentFocusRequest } from "../hooks/useFocusedComment";
import type { CommentViewer } from "./CommentItem";
import { CommentSection } from "./CommentSection";
import { ContentWithMentions } from "./ContentWithMentions";
import { PostAttachments } from "./PostAttachments";
import styles from "./PostCard.module.css";

interface PostCardProps {
  post: Post;
  /** Người đang xem; null = khách. Dùng để biết bài/bình luận nào là của mình. */
  currentUser: CommentViewer | null;
  /** Bỏ trống cả hai thì không hiện nút sửa/xóa (vd trang tìm kiếm). */
  onEdit?: (post: Post) => void;
  onDelete?: (post: Post) => Promise<void>;
  onToggleLike: (post: Post) => Promise<void>;
  onCommentCountChange: (post: Post, delta: number) => void;
  /** Chủ bài ngừng tuyển / mở lại tuyển (BR-F05-05). Bỏ trống thì không hiện nút. */
  onRecruitmentAction?: (
    post: Post,
    action: RecruitmentAction,
  ) => Promise<void>;
  /** Xin vào / hủy / nhận người làm đổi phần tuyển của bài (F07). Bỏ trống thì không hiện nút tham gia. */
  onRecruitmentChange?: (post: Post, recruitment: Recruitment) => void;
  /** Lưu / bỏ lưu xong (thẻ tự gọi API): nhận bài mới để cập nhật danh sách. */
  onSavedChange?: (post: Post) => void;
  /** Trang chi tiết: mở sẵn phần bình luận. */
  defaultCommentsOpen?: boolean;
  /** Trang chi tiết mở từ thông báo: cuộn tới và tô sáng bình luận này. */
  focusRequest?: CommentFocusRequest;
}

export type RecruitmentAction = "close" | "reopen";

type ConfirmKind = "delete" | "close";

const CONFIRM_TEXT: Record<
  ConfirmKind,
  { title: string; message: string; label: string }
> = {
  delete: {
    title: "Xóa bài viết?",
    message:
      "Bài viết và toàn bộ bình luận sẽ bị xóa vĩnh viễn. Thao tác không thể hoàn tác.",
    label: "Xóa bài viết",
  },
  close: {
    title: "Ngừng tuyển?",
    message:
      "Bài vẫn hiển thị nhưng không ai gửi yêu cầu tham gia được nữa. Bạn có thể mở lại khi nhóm còn chỗ.",
    label: "Ngừng tuyển",
  },
};

/** Dòng ngay dưới tên tác giả: tên project hoặc môn học + lớp. */
function headline(r: Recruitment): string | null {
  if (r.project) return r.project.projectName;
  const g = r.studyGroup;
  if (!g) return null;
  return g.classBased
    ? `${g.subjectName} • Lớp ${g.classCode}`
    : `${g.subjectName} • Không theo lớp`;
}

function Progress({ recruitment }: { recruitment: Recruitment }) {
  const { current, total, percent } = memberProgress(recruitment);
  return (
    <div className={styles.progress}>
      <p className={styles.progressHead}>
        <span>Tiến độ lập nhóm (tính cả chủ bài)</span>
        <span className={styles.progressValue}>
          {current}/{total} thành viên
        </span>
      </p>
      <div
        className={styles.track}
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Tiến độ lập nhóm"
      >
        <span className={styles.fill} style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function ProjectBox({ recruitment }: { recruitment: Recruitment }) {
  const project = recruitment.project;
  if (!project) return null;
  const items = [
    {
      label: "Tech stack",
      icon: iconStack,
      value: project.techStack.join(", "),
    },
    {
      label: "Vị trí cần tuyển",
      icon: iconRoles,
      value: project.roles.map((r) => `${r.role} × ${r.count}`).join(", "),
    },
    {
      label: "Yêu cầu trình độ",
      icon: iconLevel,
      value: project.levels.length
        ? project.levels.map((l) => SKILL_LEVEL_LABELS[l]).join(", ")
        : "Không yêu cầu",
    },
    { label: "Thời lượng", icon: iconTimeline, value: project.duration ?? "—" },
  ];
  return (
    <div className={styles.specBox}>
      <dl className={styles.specGrid}>
        {items.map((item) => (
          <div key={item.label} className={styles.specItem}>
            <img src={item.icon} alt="" className={styles.specIcon} />
            <div>
              <dt className={styles.label}>{item.label}</dt>
              <dd className={styles.specValue}>{item.value}</dd>
            </div>
          </div>
        ))}
      </dl>
      <Progress recruitment={recruitment} />
    </div>
  );
}

function StudyGroupBox({ recruitment }: { recruitment: Recruitment }) {
  const g = recruitment.studyGroup;
  if (!g) return null;
  const items = [
    {
      label: "Môn học & mã lớp",
      value: g.classBased
        ? `${g.subjectName} • Lớp ${g.classCode}`
        : `${g.subjectName} • Không theo lớp`,
    },
    { label: "Giảng viên", value: g.teacher ?? "—" },
    {
      label: "Năm học / học kỳ",
      value: `${g.academicYear} • ${SEMESTER_LABELS[g.semester]}`,
    },
    { label: "Lịch học / review", value: g.schedule ?? "—", purple: true },
    { label: "Hình thức", value: LEARNING_MODE_LABELS[g.learningMode] },
    {
      label: "Trường",
      value: g.majorName
        ? `${shortUniversityName(g.universityName)} • ${g.majorName}`
        : g.universityName,
    },
  ];
  return (
    <div className={`${styles.specBox} ${styles.studyBox}`}>
      <dl className={styles.studyGrid}>
        {items.map((item) => (
          <div key={item.label}>
            <dt className={styles.label}>{item.label}</dt>
            <dd
              className={
                item.purple
                  ? `${styles.studyValue} ${styles.purpleText}`
                  : styles.studyValue
              }
            >
              {item.value}
            </dd>
          </div>
        ))}
      </dl>
      {g.goal && (
        <p className={styles.goal}>
          <img src={iconGoal} alt="" />
          <span>
            <strong>Mục tiêu:</strong> {g.goal}
          </span>
        </p>
      )}
      <Progress recruitment={recruitment} />
    </div>
  );
}

export function PostCard({
  post,
  currentUser,
  onEdit,
  onDelete,
  onToggleLike,
  onCommentCountChange,
  onRecruitmentAction,
  onRecruitmentChange,
  onSavedChange,
  defaultCommentsOpen = false,
  focusRequest,
}: PostCardProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isCommentsOpen, setIsCommentsOpen] = useState(defaultCommentsOpen);
  const [confirmState, setConfirmState] = useState<{
    kind: ConfirmKind;
    busy: boolean;
    error: string | null;
  } | null>(null);
  const isMine = currentUser?.id === post.author.id;
  const canManage = isMine && onEdit !== undefined && onDelete !== undefined;
  const commentsId = `post-${post.id}-comments`;
  const { author, recruitment, seeking } = post;
  const isStudy = post.type === "FIND_STUDY_GROUP";
  const courseLine = recruitment && headline(recruitment);
  const canSetStatus =
    isMine && recruitment !== null && onRecruitmentAction !== undefined;
  // BR-F05-05: chỉ mở lại được khi nhóm còn chỗ.
  const canReopen =
    recruitment?.status === "CLOSED" &&
    recruitment.acceptedCount < recruitment.maxMembers;
  const canReport =
    currentUser !== null && currentUser !== undefined && !isMine;
  const hasMenu = canManage || canSetStatus || canReport;
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  // Trạng thái lưu do thẻ tự giữ (nơi dùng không cần nối callback); bài mới từ props thì theo props.
  const [saved, setSaved] = useState(post.savedByMe);
  const [savedFrom, setSavedFrom] = useState(post.savedByMe);
  if (savedFrom !== post.savedByMe) {
    setSavedFrom(post.savedByMe);
    setSaved(post.savedByMe);
  }

  const toggleSave = async () => {
    if (isSaving) return;
    const next = !saved;
    setIsSaving(true);
    setError(null);
    try {
      const updated = await postsApi.setSaved(post.id, next);
      setSaved(updated.savedByMe);
      onSavedChange?.(updated);
      toast.success(
        next
          ? 'Đã lưu bài viết. Xem lại ở tab "Đã lưu" trong hồ sơ của bạn.'
          : "Đã bỏ lưu bài viết.",
      );
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSaving(false);
    }
  };
  const menuTrigger = useRef<HTMLButtonElement>(null);
  // Hộp thoại mở từ menu chỉ được bật sau khi menu đóng và focus đã về nút ⋯,
  // để ConfirmDialog/ReportDialog ghi nhận đúng nút mở và trả focus về đó khi đóng.
  const afterMenuClose = useRef<(() => void) | null>(null);
  const openAfterMenu = (action: () => void) => () => {
    afterMenuClose.current = action;
  };

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (kind: ConfirmKind) => {
    setConfirmState({ kind, busy: true, error: null });
    try {
      if (kind === "delete") {
        await onDelete?.(post); // thành công: thẻ bài bị gỡ (feed) hoặc trang chuyển về feed (chi tiết)
      } else {
        await onRecruitmentAction?.(post, "close");
        setConfirmState(null);
      }
    } catch (err) {
      setConfirmState({ kind, busy: false, error: getErrorMessage(err) });
    }
  };

  return (
    <article className={styles.card} aria-labelledby={`post-${post.id}`}>
      <header className={styles.header}>
        <div className={styles.author}>
          <Link to={`/users/${author.id}`} className={styles.avatarLink}>
            <Avatar
              name={author.fullName}
              src={author.avatarUrl}
              className={
                isStudy
                  ? `${styles.avatar} ${styles.avatarStudy}`
                  : styles.avatar
              }
            />
          </Link>
          <div className={styles.authorInfo}>
            <p className={styles.authorRow}>
              <Link to={`/users/${author.id}`} className={styles.authorName}>
                {author.fullName}
              </Link>
              {author.universityName && (
                <>
                  <span className={styles.dot}>•</span>
                  <span
                    className={
                      isStudy
                        ? `${styles.chip} ${styles.chipStudy}`
                        : styles.chip
                    }
                    title={author.universityName}
                  >
                    {shortUniversityName(author.universityName)}
                  </span>
                </>
              )}
              {post.community && (
                <>
                  <span className={styles.dot}>•</span>
                  <Link
                    to={`/communities/${post.community.id}`}
                    className={`${styles.chip} ${styles.chipCommunity}`}
                    title={`Chỉ thành viên ${post.community.name} xem được bài này`}
                  >
                    <Lock size={12} aria-hidden="true" />
                    {post.community.name}
                    <span className={styles.srOnly}> (chỉ thành viên)</span>
                  </Link>
                </>
              )}
              {/* Dấu • đi cùng thời gian để khi xuống dòng không bị bỏ lơ lửng cuối dòng trên. */}
              <span className={styles.meta}>
                <span className={`${styles.dot} ${styles.metaDot}`}>•</span>
                {author.cohort && `${author.cohort} • `}
                <Link
                  to={`/posts/${post.id}`}
                  className={styles.timeLink}
                  title={formatFullDate(post.createdAt)}
                >
                  <time dateTime={post.createdAt}>
                    {timeAgo(post.createdAt)}
                  </time>
                </Link>
                {post.isEdited && " (đã sửa)"}
              </span>
            </p>
            {courseLine && (
              <p
                className={
                  isStudy
                    ? `${styles.course} ${styles.courseStudy}`
                    : styles.course
                }
              >
                <img src={isStudy ? iconSubject : iconCourse} alt="" />
                {courseLine}
                {recruitment && recruitment.status !== "RECRUITING" && (
                  <span
                    className={`${styles.status} ${recruitment.status === "FULL" ? styles.statusFull : styles.statusClosed}`}
                  >
                    {RECRUITMENT_STATUS_LABELS[recruitment.status]}
                  </span>
                )}
              </p>
            )}
          </div>
        </div>
        {hasMenu && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                ref={menuTrigger}
                type="button"
                className={styles.moreBtn}
                aria-label="Tùy chọn bài viết"
                disabled={busy}
              >
                <IconMoreHorizontal size={20} />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              onCloseAutoFocus={(event) => {
                const action = afterMenuClose.current;
                if (!action) return;
                afterMenuClose.current = null;
                event.preventDefault();
                menuTrigger.current?.focus();
                action();
              }}
            >
              {canSetStatus && recruitment.status !== "CLOSED" && (
                <DropdownMenuItem
                  onSelect={openAfterMenu(() =>
                    setConfirmState({
                      kind: "close",
                      busy: false,
                      error: null,
                    }),
                  )}
                >
                  Ngừng tuyển
                </DropdownMenuItem>
              )}
              {canSetStatus && canReopen && (
                <DropdownMenuItem
                  onSelect={() =>
                    void run(() => onRecruitmentAction(post, "reopen"))
                  }
                >
                  Mở lại tuyển
                </DropdownMenuItem>
              )}
              {canManage && (
                <>
                  <DropdownMenuItem
                    onSelect={openAfterMenu(() => onEdit?.(post))}
                  >
                    Sửa bài viết
                  </DropdownMenuItem>
                  {canSetStatus && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={openAfterMenu(() =>
                      setConfirmState({
                        kind: "delete",
                        busy: false,
                        error: null,
                      }),
                    )}
                  >
                    Xóa bài viết
                  </DropdownMenuItem>
                </>
              )}
              {canReport && (
                <DropdownMenuItem
                  onSelect={openAfterMenu(() => setIsReportOpen(true))}
                >
                  Báo cáo bài viết
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </header>

      <div className={styles.body}>
        {post.title && (
          <h2 id={`post-${post.id}`} className={styles.title}>
            {post.title}
          </h2>
        )}
        <p
          id={post.title ? undefined : `post-${post.id}`}
          className={styles.content}
        >
          <ContentWithMentions
            content={post.content}
            mentions={post.mentions}
          />
        </p>
      </div>

      <PostAttachments attachments={post.attachments} />

      {recruitment?.kind === "PROJECT" && (
        <ProjectBox recruitment={recruitment} />
      )}
      {recruitment?.kind === "STUDY_GROUP" && (
        <StudyGroupBox recruitment={recruitment} />
      )}

      {recruitment && currentUser && onRecruitmentChange && (
        <JoinAction
          post={post}
          recruitment={recruitment}
          onChange={(next) => onRecruitmentChange(post, next)}
        />
      )}

      {seeking && currentUser && !isMine && (
        <div className={styles.inviteRow}>
          <InviteButton invitee={author} viewerId={currentUser.id} />
        </div>
      )}

      {seeking && (
        <ul className={styles.tags} aria-label="Hồ sơ tìm project">
          <li className={`${styles.skill} ${styles.seekingRole}`}>
            Muốn làm: {seeking.desiredRole}
          </li>
          {seeking.skills.map((skill, index) => (
            <li key={skill.name} className={styles.skill}>
              <span
                className={
                  index < 2
                    ? styles.skillDot
                    : `${styles.skillDot} ${styles.skillDotPurple}`
                }
              />
              {skill.name}
              {skill.level && (
                <span className={styles.skillLevel}>
                  {SKILL_LEVEL_LABELS[skill.level]}
                </span>
              )}
            </li>
          ))}
          {seeking.availableTime && (
            <li className={`${styles.skill} ${styles.available}`}>
              <img src={iconClock} alt="" />
              {seeking.availableTime}
            </li>
          )}
        </ul>
      )}

      {post.tags.length > 0 && (
        <ul className={styles.tags}>
          {post.tags.map((tag) => (
            <li key={tag} className={styles.tag}>
              #{tag}
            </li>
          ))}
        </ul>
      )}

      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}

      <footer className={styles.actions}>
        <button
          type="button"
          className={
            post.likedByMe ? `${styles.action} ${styles.liked}` : styles.action
          }
          aria-pressed={post.likedByMe}
          aria-label={`Thích (${post.likeCount})`}
          onClick={() => run(() => onToggleLike(post))}
          disabled={busy}
        >
          <img src={iconLike} alt="" />
          {post.likeCount}
        </button>
        <button
          type="button"
          className={
            isCommentsOpen ? `${styles.action} ${styles.liked}` : styles.action
          }
          aria-label={`Bình luận (${post.commentCount})`}
          aria-expanded={isCommentsOpen}
          aria-controls={isCommentsOpen ? commentsId : undefined}
          onClick={() => setIsCommentsOpen((open) => !open)}
        >
          <img src={iconComment} alt="" />
          {post.commentCount}
        </button>
        <button
          type="button"
          className={styles.action}
          onClick={() => setIsShareOpen(true)}
        >
          <img src={iconShare} alt="" />
          Chia sẻ
        </button>
        <button
          type="button"
          className={saved ? `${styles.action} ${styles.liked}` : styles.action}
          aria-pressed={saved}
          aria-label="Lưu bài viết"
          title={saved ? "Bỏ lưu" : "Lưu để xem lại"}
          onClick={() => void toggleSave()}
          disabled={isSaving}
        >
          <Bookmark
            size={14}
            aria-hidden="true"
            fill={saved ? "currentColor" : "none"}
          />
        </button>
      </footer>

      {isShareOpen && (
        <SharePostDialog post={post} onClose={() => setIsShareOpen(false)} />
      )}

      {isCommentsOpen && (
        <div id={commentsId}>
          <CommentSection
            postId={post.id}
            currentUser={currentUser}
            postAuthorId={post.author.id}
            onCountChange={(delta) => onCommentCountChange(post, delta)}
            focusRequest={focusRequest}
          />
        </div>
      )}

      {isReportOpen && (
        <ReportDialog
          target={{ type: "POST", id: post.id, name: `của ${author.fullName}` }}
          onClose={() => setIsReportOpen(false)}
        />
      )}

      {confirmState && (
        <ConfirmDialog
          title={CONFIRM_TEXT[confirmState.kind].title}
          message={CONFIRM_TEXT[confirmState.kind].message}
          confirmLabel={CONFIRM_TEXT[confirmState.kind].label}
          isBusy={confirmState.busy}
          error={confirmState.error}
          onConfirm={() => void handleConfirm(confirmState.kind)}
          onCancel={() => setConfirmState(null)}
        />
      )}
    </article>
  );
}
