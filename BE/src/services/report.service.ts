import { Prisma, type ModerationAction, type ReportTargetType } from '@prisma/client';
import { prisma } from '../db/client.js';
import {
  allowedActions,
  canTransition,
  isOpenReport,
  OPEN_REPORT_STATUSES,
  reportBlocker,
} from '../policies/report.policy.js';
import { afterCursor, decodeCursor, NEWEST_FIRST, parseLimit, toPage } from '../utils/cursor.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import type { CreateReportDto, ListAdminReportsQuery, ResolveReportDto } from '../validations/report.validation.js';
import { revokeSessions } from './ban.service.js';
import { removeStored } from './profile-media.service.js';
import type { Actor } from './community.service.js';
import { notifyUser } from './notification.service.js';
import { findVisiblePost, loadViewer, userSummary } from './post.service.js';

type Tx = Prisma.TransactionClient;

const NOT_FOUND = 'Không tìm thấy nội dung cần báo cáo.';
const REPORT_NOT_FOUND = 'Không tìm thấy báo cáo.';

export const summarySelect = {
  id: true,
  fullName: true,
  university: { select: { name: true } },
  profile: { select: { avatarUrl: true } },
} satisfies Prisma.UserSelect;

/** Rút gọn nội dung để hiện trong bảng: gộp khoảng trắng, cắt kèm dấu "…". */
export function excerpt(text: string, max: number): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

// ---------- Đối tượng bị báo cáo ----------

/** BR-F12-01: người báo cáo phải thấy đối tượng. Trả về người sở hữu đối tượng (tác giả / chính người đó / chủ nhóm). */
async function findReportableOwner(type: ReportTargetType, id: string, actor: Actor): Promise<string> {
  switch (type) {
    case 'POST': {
      const post = await findVisiblePost(id, await loadViewer(actor)).catch(() => null);
      if (!post) throw new NotFoundError(NOT_FOUND);
      return post.authorId;
    }
    case 'COMMENT': {
      const comment = await prisma.comment.findFirst({ where: { id, deletedAt: null } });
      const post = comment && (await findVisiblePost(comment.postId, await loadViewer(actor)).catch(() => null));
      if (!comment || !post) throw new NotFoundError(NOT_FOUND);
      return comment.authorId;
    }
    case 'USER': {
      const user = await prisma.user.findUnique({ where: { id }, select: { id: true } });
      if (!user) throw new NotFoundError(NOT_FOUND);
      return user.id;
    }
    case 'SPACE': {
      const member = await prisma.spaceMember.findUnique({
        where: { spaceId_userId: { spaceId: id, userId: actor.userId } },
        include: { space: { select: { ownerId: true } } },
      });
      if (member?.status !== 'ACTIVE') throw new NotFoundError(NOT_FOUND);
      return member.space.ownerId;
    }
  }
}

type Summary = ReturnType<typeof userSummary>;

export interface ReportTargetView {
  exists: boolean;
  removed: boolean;
  label: string;
  excerpt: string;
  author: Summary | null;
  /** Người bị khóa khi chọn BAN_USER; null với Space. */
  ownerId: string | null;
  link: string | null;
}

const GONE: ReportTargetView = { exists: false, removed: true, label: 'Nội dung không còn tồn tại', excerpt: '', author: null, ownerId: null, link: null };

const key = (type: ReportTargetType, id: string) => `${type}:${id}`;

/** Đọc một lượt mọi đối tượng của một trang báo cáo, theo từng loại. */
export async function loadTargets(db: Tx | typeof prisma, refs: { targetType: ReportTargetType; targetId: string }[]) {
  const ids = (type: ReportTargetType) => [...new Set(refs.filter((r) => r.targetType === type).map((r) => r.targetId))];
  const [posts, comments, users, spaces] = await Promise.all([
    db.post.findMany({ where: { id: { in: ids('POST') } }, include: { author: { select: summarySelect } } }),
    db.comment.findMany({
      where: { id: { in: ids('COMMENT') } },
      include: { author: { select: summarySelect }, post: { select: { title: true, content: true } } },
    }),
    db.user.findMany({
      where: { id: { in: ids('USER') } },
      select: { ...summarySelect, email: true, status: true, profile: { select: { avatarUrl: true, bio: true } } },
    }),
    db.space.findMany({ where: { id: { in: ids('SPACE') } }, include: { owner: { select: summarySelect } } }),
  ]);
  const map = new Map<string, ReportTargetView>();
  for (const p of posts) {
    map.set(key('POST', p.id), {
      exists: true,
      removed: p.deletedAt !== null,
      label: p.title ?? excerpt(p.content, 60),
      excerpt: excerpt(p.content, 240),
      author: userSummary(p.author),
      ownerId: p.authorId,
      link: `/posts/${p.id}`,
    });
  }
  for (const c of comments) {
    map.set(key('COMMENT', c.id), {
      exists: true,
      removed: c.deletedAt !== null,
      label: `Bình luận ở bài “${c.post.title ?? excerpt(c.post.content, 40)}”`,
      excerpt: excerpt(c.content, 240),
      author: userSummary(c.author),
      ownerId: c.authorId,
      link: `/posts/${c.postId}`,
    });
  }
  for (const u of users) {
    map.set(key('USER', u.id), {
      exists: true,
      removed: u.status === 'BANNED',
      label: u.fullName,
      excerpt: u.profile?.bio ? excerpt(u.profile.bio, 240) : u.email,
      author: userSummary(u),
      ownerId: u.id,
      link: `/users/${u.id}`,
    });
  }
  for (const s of spaces) {
    map.set(key('SPACE', s.id), {
      exists: true,
      removed: s.status === 'CLOSED',
      label: s.name,
      excerpt: excerpt(s.description, 240),
      author: userSummary(s.owner),
      ownerId: null,
      link: null,
    });
  }
  return (type: ReportTargetType, id: string) => map.get(key(type, id)) ?? GONE;
}

// ---------- Hiển thị ----------

const reportInclude = {
  reporter: { select: summarySelect },
  handledBy: { select: summarySelect },
} satisfies Prisma.ReportInclude;

type ReportRow = Prisma.ReportGetPayload<{ include: typeof reportInclude }>;

function toView(row: ReportRow, target: ReportTargetView, openOnTarget: number) {
  const { ownerId: _ownerId, ...publicTarget } = target;
  return {
    id: row.id,
    targetType: row.targetType,
    targetId: row.targetId,
    reason: row.reason,
    description: row.description,
    status: row.status,
    action: row.action,
    resolutionNote: row.resolutionNote,
    reporter: userSummary(row.reporter),
    handledBy: row.handledBy ? userSummary(row.handledBy) : null,
    handledAt: row.handledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    target: publicTarget,
    openReportsOnTarget: openOnTarget,
    allowedActions: allowedActions(row.targetType),
  };
}

async function openCounts(refs: { targetType: ReportTargetType; targetId: string }[]) {
  if (!refs.length) return () => 0;
  const groups = await prisma.report.groupBy({
    by: ['targetType', 'targetId'],
    where: { status: { in: [...OPEN_REPORT_STATUSES] }, targetId: { in: [...new Set(refs.map((r) => r.targetId))] } },
    _count: { _all: true },
  });
  const counts = new Map(groups.map((g) => [key(g.targetType, g.targetId), g._count._all]));
  return (type: ReportTargetType, id: string) => counts.get(key(type, id)) ?? 0;
}

async function viewOne(id: string) {
  const row = await prisma.report.findUniqueOrThrow({ where: { id }, include: reportInclude });
  const [targetOf, countOf] = await Promise.all([loadTargets(prisma, [row]), openCounts([row])]);
  return toView(row, targetOf(row.targetType, row.targetId), countOf(row.targetType, row.targetId));
}

/** BR-F11b-05: báo kết quả cho người báo cáo. Không gửi tên admin (actorId = null) hay ghi chú nội bộ. */
function notifyReporters(reporterIds: string[], view: Awaited<ReturnType<typeof viewOne>>, outcome: 'RESOLVED' | 'REJECTED') {
  for (const id of new Set(reporterIds)) {
    notifyUser(id, 'REPORT_RESOLVED', null, { targetType: view.targetType, outcome, label: view.target.label });
  }
}

async function findReport(id: string) {
  const row = await prisma.report.findUnique({ where: { id } });
  if (!row) throw new NotFoundError(REPORT_NOT_FOUND);
  return row;
}

function requireTransition(from: Parameters<typeof canTransition>[0], to: Parameters<typeof canTransition>[1]) {
  if (!canTransition(from, to)) {
    throw new ConflictError(isOpenReport(from) ? 'Không thể chuyển báo cáo sang trạng thái này.' : 'Báo cáo này đã được xử lý.').withCode(
      'INVALID_TRANSITION',
    );
  }
}

// ---------- Hành động xử lý (BR-F12-06) ----------

/** Trả các URL ảnh hồ sơ cần xóa khỏi đĩa sau khi giao dịch xong (xóa trong giao dịch thì rollback không lấy lại được). */
async function applyAction(
  tx: Tx,
  action: ModerationAction,
  type: ReportTargetType,
  targetId: string,
  adminId: string,
): Promise<string[]> {
  if (action === 'NONE') return [];
  const target = (await loadTargets(tx, [{ targetType: type, targetId }]))(type, targetId);
  if (!target.exists) return []; // đối tượng đã bị xóa hẳn: chỉ đóng báo cáo
  const now = new Date();
  if (action === 'REMOVE_CONTENT') {
    if (type === 'POST') await tx.post.updateMany({ where: { id: targetId, deletedAt: null }, data: { deletedAt: now } });
    if (type === 'COMMENT') await tx.comment.updateMany({ where: { id: targetId, deletedAt: null }, data: { deletedAt: now } });
    if (type === 'USER') {
      // BR-F12-20: hồ sơ bị báo cáo → gỡ ảnh đại diện và ảnh bìa.
      const profile = await tx.profile.findUnique({ where: { userId: targetId }, select: { avatarUrl: true, coverUrl: true } });
      if (!profile) return [];
      await tx.profile.update({ where: { userId: targetId }, data: { avatarUrl: null, coverUrl: null } });
      return [profile.avatarUrl, profile.coverUrl].filter((url): url is string => Boolean(url));
    }
  } else if (action === 'BAN_USER') {
    if (target.ownerId === adminId) throw new BadRequestError('Không thể tự khóa tài khoản của chính mình.');
    if (target.ownerId) {
      await tx.user.update({ where: { id: target.ownerId }, data: { status: 'BANNED', bannedUntil: null } });
      await revokeSessions(tx, target.ownerId);
    }
  } else if (action === 'CLOSE_SPACE') {
    await tx.space.updateMany({ where: { id: targetId, status: 'ACTIVE' }, data: { status: 'CLOSED', closedAt: now } });
    await tx.recruitment.updateMany({ where: { space: { id: targetId } }, data: { status: 'CLOSED' } });
  }
  return [];
}

// ---------- Service ----------

export class ReportService {
  /** Sinh viên gửi báo cáo (BR-F12-01 đến 04). */
  static async create(actor: Actor, dto: CreateReportDto) {
    const ownerId = await findReportableOwner(dto.targetType, dto.targetId, actor);
    const blocker = reportBlocker({ reporterId: actor.userId, ownerId, reason: dto.reason, description: dto.description });
    if (blocker === 'SELF') throw new BadRequestError('Bạn không thể báo cáo chính mình hoặc nội dung của mình.');
    if (blocker === 'OTHER_REQUIRES_DESCRIPTION') {
      throw new BadRequestError('Vui lòng mô tả vấn đề.', { description: 'Lý do "Khác" cần có mô tả.' });
    }
    const existing = await prisma.report.findFirst({
      where: { reporterId: actor.userId, targetType: dto.targetType, targetId: dto.targetId, status: { in: [...OPEN_REPORT_STATUSES] } },
    });
    if (existing) throw new ConflictError('Bạn đã báo cáo nội dung này, admin đang xem xét.').withCode('ALREADY_REPORTED');
    const row = await prisma.report.create({ data: { reporterId: actor.userId, ...dto } });
    return { id: row.id, status: row.status, createdAt: row.createdAt.toISOString() };
  }

  static async list(query: ListAdminReportsQuery) {
    const limit = parseLimit(query.limit);
    const statusWhere =
      query.status === 'OPEN' ? { status: { in: [...OPEN_REPORT_STATUSES] } } : query.status ? { status: query.status } : {};
    const typeWhere = query.targetType ? { targetType: query.targetType } : {};
    const [rows, groups] = await Promise.all([
      prisma.report.findMany({
        where: { AND: [statusWhere, typeWhere, afterCursor(decodeCursor(query.cursor))] },
        include: reportInclude,
        orderBy: NEWEST_FIRST,
        take: limit + 1,
      }),
      prisma.report.groupBy({ by: ['status'], where: typeWhere, _count: { _all: true } }),
    ]);
    const page = toPage(rows, limit);
    const [targetOf, countOf] = await Promise.all([loadTargets(prisma, page.items), openCounts(page.items)]);
    const counts = { PENDING: 0, REVIEWED: 0, RESOLVED: 0, REJECTED: 0 };
    for (const g of groups) counts[g.status] = g._count._all;
    return {
      items: page.items.map((r) => toView(r, targetOf(r.targetType, r.targetId), countOf(r.targetType, r.targetId))),
      nextCursor: page.nextCursor,
      counts,
    };
  }

  static async review(id: string, actor: Actor) {
    const report = await findReport(id);
    requireTransition(report.status, 'REVIEWED');
    await prisma.report.update({ where: { id }, data: { status: 'REVIEWED', handledById: actor.userId, handledAt: new Date() } });
    return viewOne(id);
  }

  /** BR-F12-06, BR-F12-07: chạy hành động rồi đóng mọi báo cáo mở của cùng đối tượng. */
  static async resolve(id: string, actor: Actor, dto: ResolveReportDto) {
    const report = await findReport(id);
    requireTransition(report.status, 'RESOLVED');
    if (!allowedActions(report.targetType).includes(dto.action)) {
      throw new BadRequestError('Hành động này không áp dụng cho loại nội dung bị báo cáo.', {
        action: 'Chọn hành động phù hợp với loại nội dung.',
      });
    }
    const { files, reporterIds } = await prisma.$transaction(async (tx) => {
      // Khóa các báo cáo mở của đối tượng: hai admin xử lý cùng lúc thì chạy lần lượt.
      await tx.$queryRaw`SELECT id FROM reports WHERE target_type = ${report.targetType}::"ReportTargetType" AND target_id = ${report.targetId} FOR UPDATE`;
      const fresh = await tx.report.findUniqueOrThrow({ where: { id } });
      requireTransition(fresh.status, 'RESOLVED');
      const open = await tx.report.findMany({
        where: { targetType: report.targetType, targetId: report.targetId, status: { in: [...OPEN_REPORT_STATUSES] } },
        select: { reporterId: true },
      });
      const removed = await applyAction(tx, dto.action, report.targetType, report.targetId, actor.userId);
      await tx.report.updateMany({
        where: { targetType: report.targetType, targetId: report.targetId, status: { in: [...OPEN_REPORT_STATUSES] } },
        data: { status: 'RESOLVED', action: dto.action, resolutionNote: dto.note || null, handledById: actor.userId, handledAt: new Date() },
      });
      return { files: removed, reporterIds: open.map((r) => r.reporterId) };
    });
    await Promise.all(files.map(removeStored));
    const view = await viewOne(id);
    notifyReporters(reporterIds, view, 'RESOLVED');
    return view;
  }

  static async reject(id: string, actor: Actor, note: string) {
    const report = await findReport(id);
    requireTransition(report.status, 'REJECTED');
    await prisma.report.update({
      where: { id },
      data: { status: 'REJECTED', action: null, resolutionNote: note || null, handledById: actor.userId, handledAt: new Date() },
    });
    const view = await viewOne(id);
    notifyReporters([report.reporterId], view, 'REJECTED');
    return view;
  }
}
