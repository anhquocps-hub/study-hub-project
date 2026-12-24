// Mock Post API, dùng khi posts chạy mock. Cùng chữ ký hàm với posts-api.ts.
import { ApiError } from "../../../services/http-client";
import type { Page, PageQuery } from "../../../shared/lib/pagination";
import {
  MOCK_COMMUNITIES,
  mockMemberships,
} from "../../../test/mock-communities";
import {
  MOCK_MAJORS,
  MOCK_SUBJECTS,
  MOCK_UNIVERSITIES,
  mockDb,
} from "../../../test/mock-db";
import type {
  MentionCandidate,
  Post,
  PostInput,
  ShareTargets,
} from "../model/post-schemas";
import type {
  Recruitment,
  StudyGroupInput,
} from "../model/recruitment-schemas";
import type { PostQuery, ShareTarget } from "./posts-api";
import { recruitmentForViewer } from "./membership-mock-store";
import {
  findPost,
  mockStore,
  nowIso,
  paginate,
  requireSession,
} from "./posts-mock-store";
import { resolveMockUploads } from "./uploads-api.mock";

const DEFAULT_LIMIT = 10;
const FULL_MESSAGE = "Nhóm đã đủ người, không thể mở lại tuyển.";

/** Giống BE: chỉ tác giả mới được sửa/xóa bài của mình. */
function findOwnPost(posts: Post[], postId: string, userId: string) {
  const post = findPost(posts, postId);
  if (post.author.id !== userId)
    throw new ApiError(403, "Bạn không có quyền chỉnh sửa bài viết này.");
  return post;
}

/** Phần `viewer` phụ thuộc người đang xem nên tính lại mỗi lần trả về (dùng chung luật với mock F07). */
function forViewer(post: Post, userId: string): Post {
  return post.recruitment
    ? { ...post, recruitment: recruitmentForViewer(post, userId) }
    : post;
}

function studyGroupDetail(
  input: StudyGroupInput,
): NonNullable<Recruitment["studyGroup"]> {
  const majorId = input.majorId;
  const subjects = majorId ? (MOCK_SUBJECTS[majorId] ?? []) : [];
  const subject = subjects.find((item) => item.id === input.subjectId);
  return {
    ...input,
    universityName:
      MOCK_UNIVERSITIES.find((u) => u.id === input.universityId)?.name ??
      input.universityId,
    majorName:
      (MOCK_MAJORS[input.universityId] ?? []).find((m) => m.id === majorId)
        ?.name ?? null,
    subjectId: subject?.id ?? crypto.randomUUID(),
    subjectName: subject?.name ?? input.newSubjectName ?? "Môn học",
  };
}

/** BR-F05-02: Find Teammate tính số chỗ từ vai trò; Find Study Group lấy số người nhập. */
function buildRecruitment(
  input: PostInput,
  previous: Recruitment | null,
): Recruitment | null {
  const base = {
    id: previous?.id ?? crypto.randomUUID(),
    status: previous?.status ?? ("RECRUITING" as const),
    acceptedCount: previous?.acceptedCount ?? 0,
    spaceId: previous?.spaceId ?? null,
    viewer: previous?.viewer ?? {
      isOwner: true,
      isMember: false,
      joinRequestStatus: null,
      invitationId: null,
      invitationStatus: null,
    },
    pendingRequestCount: null,
  };
  let next: Recruitment | null = null;
  if (input.project) {
    const maxMembers = input.project.roles.reduce((sum, r) => sum + r.count, 0);
    next = {
      ...base,
      kind: "PROJECT",
      maxMembers,
      project: input.project,
      studyGroup: null,
    };
  } else if (input.studyGroup) {
    next = {
      ...base,
      kind: "STUDY_GROUP",
      maxMembers: input.studyGroup.maxMembers,
      project: null,
      studyGroup: studyGroupDetail(input.studyGroup),
    };
  }
  if (!next) return previous;
  if (next.maxMembers < next.acceptedCount) {
    throw new ApiError(
      409,
      `Nhóm đã có ${next.acceptedCount} thành viên, không thể giảm số chỗ xuống ${next.maxMembers}.`,
    );
  }
  if (next.status !== "CLOSED")
    next.status = next.acceptedCount >= next.maxMembers ? "FULL" : "RECRUITING";
  return next;
}

function applyInput(input: PostInput, previous?: Post) {
  // Đính kèm cũ giữ lại khi sửa bài + file vừa upload trong tab này.
  const known = new Map(
    [
      ...(previous?.attachments ?? []),
      ...resolveMockUploads(input.attachmentIds),
    ].map((a) => [a.id, a]),
  );
  return {
    content: input.content,
    tags: input.tags,
    attachments: input.attachmentIds.flatMap((id) => known.get(id) ?? []),
    recruitment: buildRecruitment(input, previous?.recruitment ?? null),
    seeking: input.seeking ?? previous?.seeking ?? null,
    mentions: input.mentionIds.flatMap((id) => {
      const profile = mockDb.getAccount(id)?.profile;
      return profile ? [{ id, fullName: profile.fullName }] : [];
    }),
  };
}

function searchableText(post: Post): (string | null | undefined)[] {
  const r = post.recruitment;
  return [
    post.title,
    ...post.tags,
    r?.project?.projectName,
    r?.studyGroup?.subjectName,
    r?.studyGroup?.classCode,
  ];
}

/** Giống BE visibleWhere: bài cộng đồng chỉ thành viên (và tác giả) xem được. */
function canSee(post: Post, userId: string) {
  return (
    !post.communityId ||
    post.author.id === userId ||
    mockMemberships.of(userId)[post.communityId] === "MEMBER"
  );
}

function findVisible(posts: Post[], postId: string, userId: string): Post {
  const post = findPost(posts, postId);
  if (canSee(post, userId)) return post;
  const name =
    post.community?.name ??
    MOCK_COMMUNITIES.find((c) => c.id === post.communityId)?.name ??
    "Cộng đồng";
  throw new ApiError(
    403,
    `Bài này chỉ dành cho thành viên cộng đồng ${name}.`,
    {},
    {
      code: "COMMUNITY_MEMBERS_ONLY",
      details: { community: { id: post.communityId, name } },
    },
  );
}

export async function listPosts(
  query: PostQuery = {},
  signal?: AbortSignal,
): Promise<Page<Post>> {
  await mockDb.delay(400);
  signal?.throwIfAborted();
  const keyword = query.subject?.trim().toLowerCase();
  const { posts } = mockStore.load();
  const userId = requireSession();
  const visible = posts.filter((post) => canSee(post, userId));
  const byCommunity = query.communityId
    ? visible.filter((post) => post.communityId === query.communityId)
    : visible;
  const byAuthor = query.authorId
    ? byCommunity.filter((post) => post.author.id === query.authorId)
    : byCommunity;
  const matched = keyword
    ? byAuthor.filter((post) =>
        searchableText(post).some((text) =>
          text?.toLowerCase().includes(keyword),
        ),
      )
    : byAuthor;
  const page = paginate(
    matched,
    "desc",
    query.cursor,
    query.limit ?? DEFAULT_LIMIT,
  );
  return { ...page, items: page.items.map((post) => forViewer(post, userId)) };
}

export async function getPost(
  postId: string,
  signal?: AbortSignal,
): Promise<Post> {
  await mockDb.delay(300);
  signal?.throwIfAborted();
  const userId = requireSession();
  return forViewer(findVisible(mockStore.load().posts, postId, userId), userId);
}

export async function createPost(input: PostInput): Promise<Post> {
  await mockDb.delay(500);
  const userId = requireSession();
  const profile = mockDb.getProfile(userId);
  const now = nowIso();
  const post: Post = {
    id: crypto.randomUUID(),
    author: {
      id: userId,
      fullName: profile?.fullName ?? "Bạn",
      avatarUrl: profile?.avatarUrl ?? null,
      universityName: profile?.university?.name ?? null,
      cohort: profile?.cohort ?? null,
    },
    type: input.type,
    title: null,
    ...applyInput(input),
    likeCount: 0,
    commentCount: 0,
    likedByMe: false,
    savedByMe: false,
    communityId: input.communityId ?? null,
    community: input.communityId
      ? {
          id: input.communityId,
          name:
            MOCK_COMMUNITIES.find((c) => c.id === input.communityId)?.name ??
            "Cộng đồng",
        }
      : null,
    isEdited: false,
    createdAt: now,
    updatedAt: now,
  };
  const data = mockStore.load();
  mockStore.save({ ...data, posts: [post, ...data.posts] });
  return post;
}

export async function updatePost(
  postId: string,
  input: PostInput,
): Promise<Post> {
  await mockDb.delay(500);
  const userId = requireSession();
  const data = mockStore.load();
  const post = findOwnPost(data.posts, postId, userId);
  Object.assign(post, applyInput(input, post), {
    isEdited: true,
    updatedAt: nowIso(),
  });
  mockStore.save(data);
  return forViewer(post, userId);
}

/** Xóa bài thì xóa luôn bình luận của bài. */
export async function deletePost(postId: string): Promise<void> {
  await mockDb.delay(400);
  const userId = requireSession();
  const data = mockStore.load();
  findOwnPost(data.posts, postId, userId);
  mockStore.save({
    posts: data.posts.filter((post) => post.id !== postId),
    comments: data.comments.filter((comment) => comment.postId !== postId),
  });
}

/** Mock: thứ tự lưu xấp xỉ bằng thứ tự bài (mới trước). */
export async function setSaved(postId: string, saved: boolean): Promise<Post> {
  await mockDb.delay(150);
  const userId = requireSession();
  const data = mockStore.load();
  const post = findPost(data.posts, postId);
  post.savedByMe = saved;
  mockStore.save(data);
  return forViewer(post, userId);
}

export async function listSavedPosts(
  query: PageQuery = {},
  signal?: AbortSignal,
): Promise<Page<Post>> {
  await mockDb.delay(300);
  signal?.throwIfAborted();
  const userId = requireSession();
  const saved = mockStore.load().posts.filter((post) => post.savedByMe);
  const page = paginate(
    saved,
    "desc",
    query.cursor,
    query.limit ?? DEFAULT_LIMIT,
  );
  return { ...page, items: page.items.map((post) => forViewer(post, userId)) };
}

/** Mock: vài nơi nhận mẫu. */
export async function listShareTargets(
  signal?: AbortSignal,
): Promise<ShareTargets> {
  await mockDb.delay(200);
  signal?.throwIfAborted();
  requireSession();
  return {
    spaces: [{ id: "space-expense", name: "Expense Tracker" }],
    friends: [
      {
        id: "u-bao",
        fullName: "Trần Quốc Bảo",
        avatarUrl: null,
        universityName: null,
      },
    ],
  };
}

/** Mock: không có chat thật để nhận, chỉ kiểm tra bài còn tồn tại. */
export async function sharePost(
  postId: string,
  _target: ShareTarget,
  _note: string,
): Promise<void> {
  await mockDb.delay(300);
  const userId = requireSession();
  const post = findVisible(mockStore.load().posts, postId, userId);
  if (post.communityId) {
    throw new ApiError(
      400,
      "Bài trong cộng đồng chỉ chia sẻ được bằng liên kết.",
      {},
      { code: "COMMUNITY_POST" },
    );
  }
}

export async function toggleLike(postId: string): Promise<Post> {
  await mockDb.delay(150);
  const userId = requireSession();
  const data = mockStore.load();
  const post = findPost(data.posts, postId);
  post.likedByMe = !post.likedByMe;
  post.likeCount += post.likedByMe ? 1 : -1;
  mockStore.save(data);
  return forViewer(post, userId);
}

/** BR-F05-05: owner đóng (RECRUITING/FULL → CLOSED) hoặc mở lại khi còn chỗ (CLOSED → RECRUITING). */
async function setRecruitmentStatus(
  postId: string,
  action: "close" | "reopen",
): Promise<Recruitment> {
  await mockDb.delay(300);
  const userId = requireSession();
  const data = mockStore.load();
  const post = findPost(data.posts, postId);
  const r = post.recruitment;
  if (!r) throw new ApiError(404, "Bài viết này không có thông tin tuyển.");
  if (post.author.id !== userId)
    throw new ApiError(403, "Chỉ chủ bài mới thay đổi được thông tin tuyển.");
  if (action === "close") {
    if (r.status === "CLOSED")
      throw new ApiError(409, "Bài đã ngừng tuyển rồi.");
    r.status = "CLOSED";
  } else {
    if (r.status !== "CLOSED")
      throw new ApiError(409, "Bài đang tuyển, không cần mở lại.");
    if (r.acceptedCount >= r.maxMembers) throw new ApiError(409, FULL_MESSAGE);
    r.status = "RECRUITING";
  }
  mockStore.save(data);
  return forViewer(post, userId).recruitment as Recruitment;
}

export const closeRecruitment = (postId: string) =>
  setRecruitmentStatus(postId, "close");
export const reopenRecruitment = (postId: string) =>
  setRecruitmentStatus(postId, "reopen");

export async function searchMentionUsers(
  q: string,
  signal?: AbortSignal,
): Promise<MentionCandidate[]> {
  await mockDb.delay(150);
  signal?.throwIfAborted();
  const userId = requireSession();
  const keyword = q.trim().toLowerCase();
  if (!keyword) return [];
  return mockDb
    .listAccounts()
    .filter(
      (a) =>
        a.profile.userId !== userId &&
        a.status === "ACTIVE" &&
        a.profile.fullName.toLowerCase().includes(keyword),
    )
    .slice(0, 6)
    .map((a) => ({
      id: a.profile.userId,
      fullName: a.profile.fullName,
      avatarUrl: a.profile.avatarUrl,
      universityName: a.profile.university?.name ?? null,
    }));
}
