import { Prisma, type ReportTargetType } from '@prisma/client';
import { prisma } from '../db/client.js';
import { communityStatusAfter, type CommunityAdminAction } from '../policies/community.policy.js';
import { OPEN_REPORT_STATUSES } from '../policies/report.policy.js';
import { afterCursor, decodeCursor, NEWEST_FIRST, parseLimit, toPage } from '../utils/cursor.js';
import { ConflictError, NotFoundError } from '../utils/errors.js';
import type { ListAdminCommunitiesQuery, ListAdminPostsQuery } from '../validations/report.validation.js';
import { liftExpiredBans } from './ban.service.js';
import { slugFor } from './community.service.js';
import { userSummary } from './post.service.js';
import { excerpt, loadTargets, summarySelect } from './report.service.js';
import { reindexCommunity } from './search-index.js';

const DAY = 24 * 60 * 60 * 1000;
/** Giờ Việt Nam (UTC+7), không đổi giờ theo mùa. */
const VN_OFFSET = 7 * 60 * 60 * 1000;

const OPEN = { status: { in: [...OPEN_REPORT_STATUSES] } };

/** Người sở hữu các đối tượng đang bị báo cáo mở, kèm số báo cáo (dùng cho thống kê và chi tiết người dùng). */
async function openReportsByOwner(): Promise<Map<string, number>> {
  const groups = await prisma.report.groupBy({ by: ['targetType', 'targetId'], where: OPEN, _count: { _all: true } });
  const targetOf = await loadTargets(prisma, groups);
  const byOwner = new Map<string, number>();
  for (const g of groups) {
    const t = targetOf(g.targetType, g.targetId);
    const owner = g.targetType === 'SPACE' ? t.author?.id : t.ownerId;
    if (owner) byOwner.set(owner, (byOwner.get(owner) ?? 0) + g._count._all);
  }
  return byOwner;
}

/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD. */
const vnDate = (t: number) => new Date(t + VN_OFFSET).toISOString().slice(0, 10);

// ---------- Bài viết ----------

const adminPostInclude = {
  author: { select: { ...summarySelect, status: true } },
  community: { select: { id: true, name: true } },
  _count: { select: { likes: true, comments: { where: { deletedAt: null } } } },
} satisfies Prisma.PostInclude;

type AdminPostRow = Prisma.PostGetPayload<{ include: typeof adminPostInclude }>;

async function openReportCounts(type: ReportTargetType, ids: string[]) {
  if (!ids.length) return new Map<string, number>();
  const groups = await prisma.report.groupBy({ by: ['targetId'], where: { ...OPEN, targetType: type, targetId: { in: ids } }, _count: { _all: true } });
  return new Map(groups.map((g) => [g.targetId, g._count._all]));
}

function toAdminPost(row: AdminPostRow, openReports: number) {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    content: row.content,
    tags: row.tags,
    author: userSummary(row.author),
    authorStatus: row.author.status,
    community: row.community,
    likeCount: row._count.likes,
    commentCount: row._count.comments,
    openReportCount: openReports,
    createdAt: row.createdAt.toISOString(),
    removedAt: row.deletedAt?.toISOString() ?? null,
  };
}

async function viewPost(id: string) {
  const row = await prisma.post.findUniqueOrThrow({ where: { id }, include: adminPostInclude });
  return toAdminPost(row, (await openReportCounts('POST', [id])).get(id) ?? 0);
}

// ---------- Cộng đồng ----------

const adminCommunityInclude = {
  university: { select: { id: true, name: true } },
  createdBy: { select: summarySelect },
  members: { where: { role: 'OWNER' }, take: 1, select: { user: { select: summarySelect } } },
  _count: { select: { members: { where: { status: 'ACTIVE' } }, posts: { where: { deletedAt: null } } } },
} satisfies Prisma.CommunityInclude;

type AdminCommunityRow = Prisma.CommunityGetPayload<{ include: typeof adminCommunityInclude }>;

function toAdminCommunity(row: AdminCommunityRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    type: row.type,
    visibility: row.visibility,
    status: row.status,
    university: row.university,
    subjectCode: row.subjectCode,
    memberCount: row._count.members,
    postCount: row._count.posts,
    createdBy: userSummary(row.createdBy),
    /** Chủ hiện tại; khác người tạo sau khi chuyển quyền (F15). */
    owner: row.members[0] ? userSummary(row.members[0].user) : null,
    createdAt: row.createdAt.toISOString(),
  };
}

const ACTION_LABEL: Record<CommunityAdminAction, string> = {
  approve: 'duyệt',
  reject: 'từ chối',
  archive: 'lưu trữ',
  restore: 'khôi phục',
};

// ---------- Service ----------

export class AdminService {
  /** PRD mục 31 "Statistics" (AC-F12-04). */
  static async stats() {
    await liftExpiredBans();
    const now = Date.now();
    const weekAgo = new Date(now - 7 * DAY);
    // Nửa đêm (giờ Việt Nam) của 6 ngày trước: 7 cột tính cả hôm nay.
    const firstDay = new Date(Date.parse(`${vnDate(now - 6 * DAY)}T00:00:00Z`) - VN_OFFSET);
    const [
      usersTotal,
      active7d,
      usersNew7d,
      banned,
      admins,
      postsTotal,
      postsNew7d,
      postsRemoved,
      communitiesTotal,
      communitiesPending,
      spacesTotal,
      reportsPending,
      reportsOpen,
      recentPosts,
      owners,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { refreshTokens: { some: { createdAt: { gte: weekAgo } } } } }),
      prisma.user.count({ where: { createdAt: { gte: weekAgo } } }),
      prisma.user.count({ where: { status: 'BANNED' } }),
      prisma.user.count({ where: { role: 'ADMIN' } }),
      prisma.post.count({ where: { deletedAt: null } }),
      prisma.post.count({ where: { deletedAt: null, createdAt: { gte: weekAgo } } }),
      prisma.post.count({ where: { deletedAt: { not: null } } }),
      prisma.community.count({ where: { status: 'ACTIVE' } }),
      prisma.community.count({ where: { status: 'PENDING_APPROVAL' } }),
      prisma.space.count({ where: { status: 'ACTIVE' } }),
      prisma.report.count({ where: { status: 'PENDING' } }),
      prisma.report.count({ where: OPEN }),
      prisma.post.findMany({ where: { createdAt: { gte: firstDay } }, select: { createdAt: true } }),
      openReportsByOwner(),
    ]);
    const byDay = new Map<string, number>();
    for (let i = 6; i >= 0; i--) byDay.set(vnDate(now - i * DAY), 0);
    for (const p of recentPosts) {
      const d = vnDate(p.createdAt.getTime());
      if (byDay.has(d)) byDay.set(d, byDay.get(d)! + 1);
    }
    return {
      users: {
        total: usersTotal,
        active7d,
        new7d: usersNew7d,
        banned,
        admins,
        reported: [...owners.values()].filter((n) => n >= 2).length,
      },
      posts: { total: postsTotal, new7d: postsNew7d, removed: postsRemoved },
      communities: { total: communitiesTotal, pending: communitiesPending },
      spaces: { total: spacesTotal },
      reports: { pending: reportsPending, open: reportsOpen },
      postsByDay: [...byDay].map(([date, count]) => ({ date, count })),
    };
  }

  static async listPosts(query: ListAdminPostsQuery) {
    const limit = parseLimit(query.limit);
    const conditions: Prisma.PostWhereInput[] = [afterCursor(decodeCursor(query.cursor))];
    if (query.status === 'VISIBLE') conditions.push({ deletedAt: null });
    if (query.status === 'REMOVED') conditions.push({ deletedAt: { not: null } });
    if (query.type) conditions.push({ type: query.type });
    if (query.q) {
      const contains = { contains: query.q, mode: 'insensitive' as const };
      conditions.push({ OR: [{ title: contains }, { content: contains }, { author: { fullName: contains } }] });
    }
    if (query.reported) {
      const reported = await prisma.report.findMany({ where: { ...OPEN, targetType: 'POST' }, select: { targetId: true }, distinct: ['targetId'] });
      conditions.push({ id: { in: reported.map((r) => r.targetId) } });
    }
    const rows = await prisma.post.findMany({ where: { AND: conditions }, include: adminPostInclude, orderBy: NEWEST_FIRST, take: limit + 1 });
    const page = toPage(rows, limit);
    const counts = await openReportCounts('POST', page.items.map((p) => p.id));
    return { items: page.items.map((p) => toAdminPost(p, counts.get(p.id) ?? 0)), nextCursor: page.nextCursor };
  }

  /** BR-F12-10: gỡ (xóa mềm) hoặc khôi phục. */
  static async setPostRemoved(id: string, removed: boolean) {
    const post = await prisma.post.findUnique({ where: { id }, select: { deletedAt: true } });
    if (!post) throw new NotFoundError('Không tìm thấy bài viết.');
    if (removed === (post.deletedAt !== null)) {
      throw new ConflictError(removed ? 'Bài viết này đã bị gỡ.' : 'Bài viết này đang hiển thị.').withCode('INVALID_TRANSITION');
    }
    await prisma.post.update({ where: { id }, data: { deletedAt: removed ? new Date() : null } });
    return viewPost(id);
  }

  static async listCommunities(query: ListAdminCommunitiesQuery) {
    const limit = parseLimit(query.limit);
    const filters: Prisma.CommunityWhereInput[] = [];
    if (query.type) filters.push({ type: query.type });
    if (query.q) {
      const contains = { contains: query.q, mode: 'insensitive' as const };
      filters.push({ OR: [{ name: contains }, { subjectCode: contains }, { university: { name: contains } }] });
    }
    const [rows, groups] = await Promise.all([
      prisma.community.findMany({
        where: { AND: [...filters, query.status ? { status: query.status } : {}, afterCursor(decodeCursor(query.cursor))] },
        include: adminCommunityInclude,
        orderBy: NEWEST_FIRST,
        take: limit + 1,
      }),
      prisma.community.groupBy({ by: ['status'], where: { AND: filters }, _count: { _all: true } }),
    ]);
    const page = toPage(rows, limit);
    const counts = { ACTIVE: 0, PENDING_APPROVAL: 0, REJECTED: 0, ARCHIVED: 0 };
    for (const g of groups) counts[g.status] = g._count._all;
    return { items: page.items.map(toAdminCommunity), nextCursor: page.nextCursor, counts };
  }

  /** BR-F12-11, BR-F12-12. Cộng đồng không còn hoạt động thì đổi slug để tên đó dùng lại được (như F03 archive). */
  static async changeCommunityStatus(id: string, action: CommunityAdminAction) {
    const community = await prisma.community.findUnique({ where: { id } });
    if (!community) throw new NotFoundError('Không tìm thấy cộng đồng.');
    const next = communityStatusAfter(action, community.status);
    if (!next) {
      throw new ConflictError(`Không thể ${ACTION_LABEL[action]} cộng đồng ở trạng thái hiện tại.`).withCode('INVALID_TRANSITION');
    }
    let slug = community.slug;
    if (next === 'ARCHIVED') slug = `archived:${id}`;
    if (next === 'REJECTED') slug = `rejected:${id}`;
    if (action === 'restore') {
      slug = slugFor(community);
      const taken = await prisma.community.findUnique({ where: { slug }, select: { id: true } });
      if (taken && taken.id !== id) {
        throw new ConflictError('Đã có cộng đồng đang hoạt động trùng tên. Hãy đổi tên cộng đồng đó trước.').withCode('NAME_TAKEN');
      }
    }
    await prisma.community.update({ where: { id }, data: { status: next, slug } });
    await reindexCommunity(id);
    return toAdminCommunity(await prisma.community.findUniqueOrThrow({ where: { id }, include: adminCommunityInclude }));
  }

  /** AC-F12-12: phần hoạt động trong ô chi tiết người dùng. */
  static async userActivity(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
    if (!user) throw new NotFoundError('Không tìm thấy người dùng này.');
    const [posts, spaceCount, memberships, recent, owners] = await Promise.all([
      prisma.post.count({ where: { authorId: userId, deletedAt: null } }),
      prisma.spaceMember.count({ where: { userId, status: 'ACTIVE', space: { status: 'ACTIVE' } } }),
      prisma.spaceMember.findMany({
        where: { userId, status: 'ACTIVE' },
        orderBy: { joinedAt: 'desc' },
        take: 5,
        include: { space: { select: { id: true, name: true, status: true, _count: { select: { members: { where: { status: 'ACTIVE' } } } } } } },
      }),
      prisma.post.findMany({
        where: { authorId: userId },
        orderBy: NEWEST_FIRST,
        take: 5,
        include: { _count: { select: { likes: true, comments: { where: { deletedAt: null } } } } },
      }),
      openReportsByOwner(),
    ]);
    return {
      stats: { posts, spaces: spaceCount, reports: owners.get(userId) ?? 0 },
      spaces: memberships.map((m) => ({
        id: m.space.id,
        name: m.space.name,
        role: m.role,
        memberCount: m.space._count.members,
        status: m.space.status,
      })),
      recentPosts: recent.map((p) => ({
        id: p.id,
        title: p.title ?? excerpt(p.content, 60),
        excerpt: excerpt(p.content, 160),
        createdAt: p.createdAt.toISOString(),
        likeCount: p._count.likes,
        commentCount: p._count.comments,
        removed: p.deletedAt !== null,
      })),
    };
  }
}
