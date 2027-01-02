import { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import { afterCursor, decodeCursor, NEWEST_FIRST, parseLimit, toPage } from '../utils/cursor.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { CreatePostDto, ListPostsQuery, ListSavedPostsQuery, UpdatePostDto } from '../validations/post.validation.js';
import type { Actor } from './community.service.js';
import { excerptOf, notifyPostLiked, notifyUser } from './notification.service.js';
import { createPostDetails, recruitmentInclude, toRecruitmentView, toSeekingView } from './recruitment.service.js';
import { reindexPost } from './search-index.js';
import { isSchoolVerified, verificationSelect } from './school-verification.service.js';

const NOT_FOUND = 'Không tìm thấy bài viết.';
export const MAX_IMAGES = 4;
export const MAX_FILES = 3;

/** Những gì về người xem cần để lọc quyền xem (BR-F04-06) và bảng tin (BR-F04-09). */
export interface Viewer extends Actor {
  universityId: string | null;
  /** F14: đã xác minh đúng trường đang chọn. */
  schoolVerified: boolean;
  communityIds: string[];
  /** Skill và interest, chữ thường, để so với tag của bài. */
  interestKeys: string[];
  /** Môn đang học (F02), để đưa bài nhóm học của môn đó lên bảng tin. */
  subjectIds: string[];
}

export async function loadViewer(actor: Actor): Promise<Viewer> {
  const user = await prisma.user.findUnique({
    where: { id: actor.userId },
    select: {
      universityId: true,
      ...verificationSelect,
      profile: { select: { skills: true, interests: true } },
      communityMemberships: { where: { status: 'ACTIVE' }, select: { communityId: true } },
      subjects: { select: { subjectId: true } },
    },
  });
  const keys = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === 'string' && value.trim()) keys.add(value.trim().toLowerCase());
  };
  const skills = user?.profile?.skills;
  if (Array.isArray(skills)) for (const s of skills) add(typeof s === 'object' && s ? (s as { name?: unknown }).name : s);
  const interests = user?.profile?.interests;
  if (Array.isArray(interests)) interests.forEach(add);

  return {
    ...actor,
    universityId: user?.universityId ?? null,
    schoolVerified: user ? isSchoolVerified(user) : false,
    communityIds: user?.communityMemberships.map((m) => m.communityId) ?? [],
    interestKeys: [...keys],
    subjectIds: user?.subjects.map((s) => s.subjectId) ?? [],
  };
}

/**
 * BR-F04-06: bài người xem được phép thấy. Bài trong cộng đồng chỉ thành viên ACTIVE của cộng đồng đó xem được,
 * dù cộng đồng Public hay cùng trường (BR-F03-12); tác giả luôn xem được bài của mình, kể cả khi đã rời.
 */
export function visibleWhere(viewer: Viewer): Prisma.PostWhereInput {
  return {
    deletedAt: null,
    OR: [
      { communityId: null },
      { authorId: viewer.userId },
      ...(viewer.communityIds.length ? [{ communityId: { in: viewer.communityIds } }] : []),
    ],
  };
}

/** BR-F04-09 / BR-F04-10: bài liên quan tới người xem; chưa có dữ liệu gì thì không lọc. */
export function relevanceWhere(viewer: Viewer): Prisma.PostWhereInput {
  const conditions: Prisma.PostWhereInput[] = [{ authorId: viewer.userId }];
  if (viewer.communityIds.length) conditions.push({ communityId: { in: viewer.communityIds } });
  if (viewer.universityId) conditions.push({ author: { universityId: viewer.universityId } });
  if (viewer.subjectIds.length) conditions.push({ recruitment: { studyGroup: { subjectId: { in: viewer.subjectIds } } } });
  if (viewer.interestKeys.length) conditions.push({ tagKeys: { hasSome: viewer.interestKeys } });
  return conditions.length === 1 ? {} : { OR: conditions };
}

export function postInclude(viewerId: string) {
  return {
    author: { select: { id: true, fullName: true, university: { select: { name: true } }, profile: { select: { avatarUrl: true } } } },
    attachments: { orderBy: { position: 'asc' } },
    likes: { where: { userId: viewerId }, select: { userId: true } },
    saves: { where: { userId: viewerId }, select: { id: true } },
    _count: { select: { likes: true, comments: { where: { deletedAt: null } } } },
    recruitment: { include: recruitmentInclude(viewerId) },
    seeking: true,
    mentions: { orderBy: { position: 'asc' }, select: { user: { select: { id: true, fullName: true } } } },
    community: { select: { id: true, name: true } },
  } satisfies Prisma.PostInclude;
}

export type PostRow = Prisma.PostGetPayload<{ include: ReturnType<typeof postInclude> }>;

export function userSummary(user: { id: string; fullName: string; university: { name: string } | null; profile: { avatarUrl: string | null } | null }) {
  return {
    id: user.id,
    fullName: user.fullName,
    avatarUrl: user.profile?.avatarUrl ?? null,
    universityName: user.university?.name ?? null,
  };
}

export function toAttachment(upload: { id: string; kind: 'IMAGE' | 'FILE'; storedName: string; fileName: string; mimeType: string; size: number }) {
  return {
    id: upload.id,
    kind: upload.kind,
    url: `/files/${upload.storedName}`,
    fileName: upload.fileName,
    mimeType: upload.mimeType,
    size: upload.size,
  };
}

/** Đúng schema `Post` trong openapi.yaml. */
export function toPostView(row: PostRow, viewerId: string) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    content: row.content,
    tags: row.tags,
    attachments: row.attachments.map(toAttachment),
    author: userSummary(row.author),
    communityId: row.communityId,
    /** Cộng đồng chứa bài (chỉ thành viên xem được bài này, BR-F03-12); null = bài trên bảng tin. */
    community: row.community,
    likeCount: row._count.likes,
    commentCount: row._count.comments,
    likedByMe: row.likes.length > 0,
    savedByMe: row.saves.length > 0,
    isEdited: row.editedAt !== null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    recruitment: row.recruitment ? toRecruitmentView(row.recruitment, viewerId) : null,
    seeking: row.seeking ? toSeekingView(row.seeking) : null,
    mentions: row.mentions.map((m) => m.user),
  };
}

/**
 * Bài còn tồn tại và người xem được thấy. Bài của cộng đồng mà người xem chưa tham gia: 403
 * `COMMUNITY_MEMBERS_ONLY` kèm tên cộng đồng để FE mời tham gia. Còn lại 404.
 */
export async function findVisiblePost(postId: string, viewer: Viewer) {
  const post = await prisma.post.findFirst({ where: { id: postId, ...visibleWhere(viewer) } });
  if (post) return post;
  const locked = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null, communityId: { not: null } },
    select: { community: { select: { id: true, name: true, status: true } } },
  });
  const community = locked?.community;
  if (community && community.status === 'ACTIVE') {
    throw new ForbiddenError(`Bài này chỉ dành cho thành viên cộng đồng ${community.name}.`)
      .withCode('COMMUNITY_MEMBERS_ONLY')
      .withDetails({ community: { id: community.id, name: community.name } });
  }
  throw new NotFoundError(NOT_FOUND);
}

async function view(postId: string, viewerId: string) {
  const row = await prisma.post.findUniqueOrThrow({ where: { id: postId }, include: postInclude(viewerId) });
  return toPostView(row, viewerId);
}

/**
 * BR-F04-04: file phải do chính người đăng upload, chưa gắn vào bài khác (`postId` cho phép khi sửa bài),
 * tối đa 4 ảnh và 3 file. Trả về danh sách theo đúng thứ tự gửi lên.
 */
async function checkAttachments(ids: string[], ownerId: string, postId: string | null) {
  if (!ids.length) return;
  const uploads = await prisma.upload.findMany({ where: { id: { in: ids } } });
  const usable = uploads.filter((u) => u.ownerId === ownerId && (u.postId === null || u.postId === postId));
  if (usable.length !== ids.length) {
    throw new BadRequestError('Có tệp đính kèm không hợp lệ.', {
      attachmentIds: 'Tệp đính kèm không tồn tại, không phải của bạn, hoặc đã dùng ở bài khác. Hãy tải lên lại.',
    });
  }
  const images = usable.filter((u) => u.kind === 'IMAGE').length;
  if (images > MAX_IMAGES || usable.length - images > MAX_FILES) {
    throw new BadRequestError('Quá nhiều tệp đính kèm.', {
      attachmentIds: `Mỗi bài tối đa ${MAX_IMAGES} ảnh và ${MAX_FILES} file.`,
    });
  }
}

async function attach(tx: Prisma.TransactionClient, postId: string, ids: string[]) {
  await tx.upload.updateMany({ where: { postId, id: { notIn: ids } }, data: { postId: null } });
  await Promise.all(ids.map((id, position) => tx.upload.update({ where: { id }, data: { postId, position } })));
}

/**
 * Người được gắn thẻ phải tồn tại và đang hoạt động; tự gắn thẻ mình thì bỏ qua. Bài trong cộng đồng:
 * người không phải thành viên bị bỏ qua (họ không đọc được bài, BR-F03-12).
 */
async function checkMentions(ids: string[], authorId: string, communityId: string | null): Promise<string[]> {
  let others = ids.filter((id) => id !== authorId);
  if (others.length && communityId) {
    const members = await prisma.communityMember.findMany({
      where: { communityId, status: 'ACTIVE', userId: { in: others } },
      select: { userId: true },
    });
    const memberIds = new Set(members.map((m) => m.userId));
    others = others.filter((id) => memberIds.has(id));
  }
  if (!others.length) return [];
  const found = await prisma.user.count({ where: { id: { in: others }, status: 'ACTIVE' } });
  if (found !== others.length) {
    throw new BadRequestError('Có người được gắn thẻ không hợp lệ.', { mentionIds: 'Người được gắn thẻ không tồn tại hoặc đã bị khóa.' });
  }
  return others;
}

async function saveMentions(tx: Prisma.TransactionClient, postId: string, userIds: string[]) {
  await tx.postMention.deleteMany({ where: { postId } });
  if (userIds.length) await tx.postMention.createMany({ data: userIds.map((userId, position) => ({ postId, userId, position })) });
}

/** BR-F11b-04: `userIds` đã qua checkMentions nên chỉ còn người xem được bài. */
function notifyMentioned(post: { id: string; content: string }, authorId: string, userIds: string[]) {
  for (const userId of userIds) notifyUser(userId, 'MENTIONED', authorId, { postId: post.id, excerpt: excerptOf(post.content) });
}

export class PostService {
  static async list(actor: Actor, query: ListPostsQuery) {
    const viewer = await loadViewer(actor);
    const limit = parseLimit(query.limit);
    const filters: Prisma.PostWhereInput[] = [visibleWhere(viewer), afterCursor(decodeCursor(query.cursor))];
    if (query.communityId) filters.push({ communityId: query.communityId });
    if (query.authorId) filters.push({ authorId: query.authorId });
    if (query.subjectId) filters.push({ recruitment: { studyGroup: { subjectId: query.subjectId } } });
    if (query.subject) {
      const text = query.subject;
      filters.push({
        OR: [
          { tagKeys: { has: text.toLowerCase() } },
          { title: { contains: text, mode: 'insensitive' } },
          { content: { contains: text, mode: 'insensitive' } },
        ],
      });
    }
    const isHomeFeed = !query.communityId && !query.authorId && !query.subject && !query.subjectId;
    if (isHomeFeed) filters.push(relevanceWhere(viewer));

    const rows = await prisma.post.findMany({
      where: { AND: filters },
      include: postInclude(actor.userId),
      orderBy: NEWEST_FIRST,
      take: limit + 1,
    });
    const page = toPage(rows, limit);
    return { items: page.items.map((row) => toPostView(row, actor.userId)), nextCursor: page.nextCursor };
  }

  static async get(postId: string, actor: Actor) {
    await findVisiblePost(postId, await loadViewer(actor));
    return view(postId, actor.userId);
  }

  static async create(actor: Actor, dto: CreatePostDto) {
    if (dto.communityId) {
      const community = await prisma.community.findUnique({ where: { id: dto.communityId }, select: { status: true } });
      if (!community || community.status !== 'ACTIVE') {
        throw new BadRequestError('Cộng đồng không tồn tại.', { communityId: 'Cộng đồng không tồn tại.' });
      }
      const member = await prisma.communityMember.findUnique({
        where: { communityId_userId: { communityId: dto.communityId, userId: actor.userId } },
      });
      if (member?.status !== 'ACTIVE') throw new ForbiddenError('Bạn cần tham gia cộng đồng trước khi đăng bài.');
    }
    await checkAttachments(dto.attachmentIds, actor.userId, null);
    const mentionIds = await checkMentions(dto.mentionIds, actor.userId, dto.communityId);

    const post = await prisma.$transaction(async (tx) => {
      const created = await tx.post.create({
        data: {
          authorId: actor.userId,
          type: dto.type,
          title: dto.title,
          content: dto.content,
          tags: dto.tags,
          tagKeys: dto.tags.map((t) => t.toLowerCase()),
          communityId: dto.communityId,
        },
      });
      await attach(tx, created.id, dto.attachmentIds);
      await saveMentions(tx, created.id, mentionIds);
      await createPostDetails(tx, created.id, actor.userId, dto);
      await reindexPost(created.id, tx);
      return created;
    });
    notifyMentioned(post, actor.userId, mentionIds);
    return view(post.id, actor.userId);
  }

  static async update(postId: string, actor: Actor, dto: UpdatePostDto) {
    const post = await findVisiblePost(postId, await loadViewer(actor));
    if (post.authorId !== actor.userId) throw new ForbiddenError('Chỉ tác giả mới sửa được bài viết.');
    if (dto.attachmentIds) await checkAttachments(dto.attachmentIds, actor.userId, postId);
    const mentionIds = dto.mentionIds && (await checkMentions(dto.mentionIds, actor.userId, post.communityId));

    const { updated, newMentionIds } = await prisma.$transaction(async (tx) => {
      const updated = await tx.post.update({
        where: { id: postId },
        data: {
          ...(dto.title !== undefined && { title: dto.title }),
          ...(dto.content !== undefined && { content: dto.content }),
          ...(dto.tags !== undefined && { tags: dto.tags, tagKeys: dto.tags.map((t) => t.toLowerCase()) }),
          editedAt: new Date(),
        },
      });
      if (dto.attachmentIds) await attach(tx, postId, dto.attachmentIds);
      let newMentionIds: string[] = [];
      if (mentionIds) {
        const before = await tx.postMention.findMany({ where: { postId }, select: { userId: true } });
        const known = new Set(before.map((m) => m.userId));
        newMentionIds = mentionIds.filter((id) => !known.has(id));
        await saveMentions(tx, postId, mentionIds);
      }
      await reindexPost(postId, tx);
      return { updated, newMentionIds };
    });
    notifyMentioned(updated, actor.userId, newMentionIds);
    return view(postId, actor.userId);
  }

  static async remove(postId: string, actor: Actor) {
    const post = await findVisiblePost(postId, await loadViewer(actor));
    if (post.authorId !== actor.userId && actor.role !== 'ADMIN') {
      throw new ForbiddenError('Chỉ tác giả hoặc quản trị viên mới xóa được bài viết.');
    }
    await prisma.post.update({ where: { id: postId }, data: { deletedAt: new Date() } });
  }

  /** BR-F04-14: like nếu chưa, bỏ like nếu đã like. */
  static async toggleLike(postId: string, actor: Actor) {
    const post = await findVisiblePost(postId, await loadViewer(actor));
    const key = { postId, userId: actor.userId };
    const removed = await prisma.postLike.deleteMany({ where: key });
    if (removed.count === 0) {
      try {
        await prisma.postLike.create({ data: key });
        notifyPostLiked(post, actor.userId);
      } catch (error) {
        // Hai request like cùng lúc của cùng người: bản ghi đã có, coi như đã like.
        if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')) throw error;
      }
    }
    return view(postId, actor.userId);
  }

  /** Lưu / bỏ lưu bài để xem lại. Lưu bài đã lưu, hoặc bỏ lưu bài chưa lưu, không lỗi. */
  static async setSaved(postId: string, actor: Actor, saved: boolean) {
    await findVisiblePost(postId, await loadViewer(actor));
    const key = { userId: actor.userId, postId };
    if (saved) await prisma.savedPost.upsert({ where: { userId_postId: key }, create: key, update: {} });
    else await prisma.savedPost.deleteMany({ where: key });
    return view(postId, actor.userId);
  }

  /**
   * Trang "Đã lưu": bài người xem đã lưu, lưu gần nhất trước. Bài đã xóa, hoặc không còn được xem
   * (vd. đã rời cộng đồng giới hạn), thì không hiện. Cursor theo thời điểm lưu.
   */
  static async listSaved(actor: Actor, query: ListSavedPostsQuery) {
    const viewer = await loadViewer(actor);
    const limit = parseLimit(query.limit);
    const rows = await prisma.savedPost.findMany({
      where: { AND: [{ userId: actor.userId, post: visibleWhere(viewer) }, afterCursor(decodeCursor(query.cursor))] },
      include: { post: { include: postInclude(actor.userId) } },
      orderBy: NEWEST_FIRST,
      take: limit + 1,
    });
    const page = toPage(rows, limit);
    return { items: page.items.map((row) => toPostView(row.post, actor.userId)), nextCursor: page.nextCursor };
  }
}
