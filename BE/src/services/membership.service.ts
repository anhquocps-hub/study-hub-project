import { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import {
  JOIN_BLOCKER_MESSAGES,
  joinRequestBlocker,
  spaceNameFor,
  statusAfterMemberAdded,
  takesSeat,
} from '../policies/recruitment.policy.js';
import { afterCursor, decodeCursor, NEWEST_FIRST, parseLimit, toPage } from '../utils/cursor.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type {
  CreateInvitationDto,
  ListInvitationsQuery,
  ListJoinRequestsQuery,
} from '../validations/membership.validation.js';
import type { Actor } from './community.service.js';
import { publishEvent } from './events.js';
import { findVisiblePost, loadViewer } from './post.service.js';
import { recruitmentInclude, toRecruitmentView } from './recruitment.service.js';

const NO_RECRUITMENT = 'Bài viết này không có thông tin tuyển.';
const REQUEST_NOT_FOUND = 'Không tìm thấy yêu cầu tham gia.';
const INVITATION_NOT_FOUND = 'Không tìm thấy lời mời.';

type Tx = Prisma.TransactionClient;

// ---------- Hiển thị ----------

const personSelect = {
  id: true,
  fullName: true,
  university: { select: { name: true } },
  profile: { select: { avatarUrl: true, skills: true } },
} satisfies Prisma.UserSelect;

type PersonRow = Prisma.UserGetPayload<{ select: typeof personSelect }>;

/** UserSummary + kỹ năng (owner xem để chọn người, spec F07 mục 9). */
function toPerson(user: PersonRow) {
  const skills = Array.isArray(user.profile?.skills) ? (user.profile.skills as { name?: unknown }[]) : [];
  return {
    id: user.id,
    fullName: user.fullName,
    avatarUrl: user.profile?.avatarUrl ?? null,
    universityName: user.university?.name ?? null,
    skills: skills.flatMap((s) => (typeof s?.name === 'string' ? [s.name] : [])).slice(0, 8),
  };
}

/** Đủ để đặt tên nhóm (project / môn + lớp) như tên Space sẽ tạo. */
const titleSelect = {
  postId: true,
  project: { select: { projectName: true } },
  studyGroup: { select: { classCode: true, subject: { select: { name: true } } } },
} satisfies Prisma.RecruitmentSelect;

function titleOf({ project, studyGroup }: Prisma.RecruitmentGetPayload<{ select: typeof titleSelect }>) {
  return spaceNameFor({
    project,
    studyGroup: studyGroup && { subjectName: studyGroup.subject.name, classCode: studyGroup.classCode },
  });
}

const requestInclude = {
  user: { select: personSelect },
  recruitment: { select: titleSelect },
} satisfies Prisma.JoinRequestInclude;

type RequestRow = Prisma.JoinRequestGetPayload<{ include: typeof requestInclude }>;

/** Đúng schema `JoinRequest` trong openapi.yaml; thêm `title` để người xin vào biết là nhóm nào. */
function toRequestView(row: RequestRow) {
  return {
    id: row.id,
    postId: row.recruitment.postId,
    recruitmentId: row.recruitmentId,
    title: titleOf(row.recruitment),
    user: toPerson(row.user),
    message: row.message,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
  };
}

const invitationInclude = {
  inviter: { select: personSelect },
  invitee: { select: personSelect },
  recruitment: { select: titleSelect },
} satisfies Prisma.InvitationInclude;

type InvitationRow = Prisma.InvitationGetPayload<{ include: typeof invitationInclude }>;

/** Đúng schema `Invitation`; thêm `title` (tên project / nhóm học) để người được mời biết là nhóm nào. */
function toInvitationView(row: InvitationRow) {
  return {
    id: row.id,
    postId: row.recruitment.postId,
    recruitmentId: row.recruitmentId,
    title: titleOf(row.recruitment),
    inviter: toPerson(row.inviter),
    invitee: toPerson(row.invitee),
    message: row.message,
    status: row.status,
    createdAt: row.createdAt.toISOString(),
    respondedAt: row.respondedAt?.toISOString() ?? null,
  };
}

// ---------- Đọc dữ liệu tuyển ----------

/** Bài còn hiện với người gọi và là bài tuyển; không thì 404. */
async function findRecruitmentOfPost(postId: string, actor: Actor) {
  await findVisiblePost(postId, await loadViewer(actor));
  const recruitment = await prisma.recruitment.findUnique({
    where: { postId },
    include: { space: { select: { id: true, members: { select: { userId: true, status: true } } } } },
  });
  if (!recruitment) throw new NotFoundError(NO_RECRUITMENT);
  return recruitment;
}

type MembershipState = 'NONE' | 'ACTIVE' | 'BANNED';

function membershipOf(space: { members: { userId: string; status: string }[] } | null, userId: string): MembershipState {
  const row = space?.members.find((m) => m.userId === userId);
  if (!row) return 'NONE';
  return row.status === 'BANNED' ? 'BANNED' : row.status === 'ACTIVE' ? 'ACTIVE' : 'NONE';
}

async function recruitmentView(recruitmentId: string, viewerId: string) {
  const row = await prisma.recruitment.findUniqueOrThrow({ where: { id: recruitmentId }, include: recruitmentInclude(viewerId) });
  return toRecruitmentView(row, viewerId);
}

function pageQuery(query: { cursor?: string; limit?: string }) {
  return { limit: parseLimit(query.limit), cursor: afterCursor(decodeCursor(query.cursor)) };
}

// ---------- Nhận thành viên (BR-F07-09) ----------

/**
 * Thêm một người vào nhóm của bài tuyển, trong transaction của người gọi.
 * Khóa dòng `recruitments` trước khi đọc: hai lần nhận song song chạy lần lượt,
 * nên không tạo hai Space và không nhận quá số chỗ (AC-F07-08, AC-F07-09).
 */
async function addMember(tx: Tx, recruitmentId: string, userId: string) {
  await tx.$queryRaw`SELECT id FROM recruitments WHERE id = ${recruitmentId} FOR UPDATE`;
  const r = await tx.recruitment.findUniqueOrThrow({
    where: { id: recruitmentId },
    include: {
      project: { select: { projectName: true } },
      studyGroup: { select: { classCode: true, subject: { select: { name: true } } } },
      space: { select: { id: true, members: { select: { userId: true, status: true, joinedVia: true } } } },
    },
  });
  if (r.status !== 'RECRUITING') {
    throw new ConflictError(JOIN_BLOCKER_MESSAGES.NOT_RECRUITING).withCode('NOT_RECRUITING');
  }
  const state = membershipOf(r.space, userId);
  if (state === 'ACTIVE') throw new ConflictError(JOIN_BLOCKER_MESSAGES.ALREADY_MEMBER).withCode('ALREADY_MEMBER');
  if (state === 'BANNED') throw new ConflictError('Người này đã bị chặn khỏi nhóm.').withCode('BANNED');

  const accepted = r.space?.members.filter((m) => m.status === 'ACTIVE' && takesSeat(m, r.ownerId)).length ?? 0;
  if (accepted >= r.maxMembers) throw new ConflictError('Nhóm đã đủ người.').withCode('FULL');

  let spaceId = r.space?.id;
  const spaceCreated = !spaceId;
  if (!spaceId) {
    const space = await tx.space.create({
      data: {
        name: spaceNameFor({
          project: r.project,
          studyGroup: r.studyGroup && { subjectName: r.studyGroup.subject.name, classCode: r.studyGroup.classCode },
        }),
        ownerId: r.ownerId,
        recruitmentId: r.id,
        members: { create: { userId: r.ownerId, role: 'OWNER', joinedVia: 'OWNER' } },
        channels: { create: { name: 'general', isDefault: true, createdById: r.ownerId } },
      },
    });
    spaceId = space.id;
  }
  await tx.spaceMember.upsert({
    where: { spaceId_userId: { spaceId, userId } },
    update: { status: 'ACTIVE', role: 'MEMBER', joinedAt: new Date(), joinedVia: 'RECRUITMENT' },
    create: { spaceId, userId, role: 'MEMBER', joinedVia: 'RECRUITMENT' },
  });
  await tx.recruitment.update({
    where: { id: r.id },
    data: { status: statusAfterMemberAdded(r.status, accepted + 1, r.maxMembers) },
  });
  return { spaceId, spaceCreated, ownerId: r.ownerId };
}

/**
 * Q-F07-03: thành viên rời, bị kick hoặc bị ban thì trả lại chỗ.
 * Bài `FULL` còn chỗ thì về `RECRUITING`; `CLOSED` giữ nguyên. F08 gọi sau mỗi lần bớt thành viên.
 */
export async function syncSeatsOfSpace(spaceId: string, db: Tx | typeof prisma = prisma) {
  const space = await db.space.findUnique({
    where: { id: spaceId },
    select: { ownerId: true, members: { where: { status: 'ACTIVE' }, select: { userId: true, joinedVia: true } }, recruitment: true },
  });
  const r = space?.recruitment;
  if (!space || !r || r.status !== 'FULL') return;
  const accepted = space.members.filter((m) => takesSeat(m, space.ownerId)).length;
  if (accepted < r.maxMembers) await db.recruitment.update({ where: { id: r.id }, data: { status: 'RECRUITING' } });
}

// ---------- Yêu cầu tham gia ----------

export class JoinRequestService {
  /** BR-F07-02, BR-F07-03: gửi mới, hoặc gửi lại yêu cầu đã hủy. */
  static async create(postId: string, actor: Actor, message: string) {
    const r = await findRecruitmentOfPost(postId, actor);
    const existing = await prisma.joinRequest.findUnique({
      where: { recruitmentId_userId: { recruitmentId: r.id, userId: actor.userId } },
    });
    const state = membershipOf(r.space, actor.userId);
    // Đã được nhận nhưng sau đó rời / bị kick thì được xin lại; bị ban thì coi như bị từ chối (BR-F07-13).
    const previous = existing?.status === 'ACCEPTED' && state === 'NONE' ? null : (existing?.status ?? null);
    const blocker =
      state === 'BANNED' && r.ownerId !== actor.userId
        ? 'REJECTED_BEFORE'
        : joinRequestBlocker({
            status: r.status,
            ownerId: r.ownerId,
            userId: actor.userId,
            existing: previous,
            isMember: state === 'ACTIVE',
          });
    if (blocker === 'OWNER') throw new ForbiddenError(JOIN_BLOCKER_MESSAGES.OWNER).withCode('OWNER');
    if (blocker) throw new ConflictError(JOIN_BLOCKER_MESSAGES[blocker]).withCode(blocker);

    const data = { message, status: 'PENDING' as const, decidedAt: null, decidedById: null, createdAt: new Date() };
    const row = existing
      ? await prisma.joinRequest.update({ where: { id: existing.id }, data, include: requestInclude })
      : await prisma.joinRequest.create({
          data: { recruitmentId: r.id, userId: actor.userId, message },
          include: requestInclude,
        });
    publishEvent({ type: 'JOIN_REQUEST_CREATED', to: r.ownerId, actorId: actor.userId, recruitmentId: r.id, joinRequestId: row.id });
    return toRequestView(row);
  }

  /** BR-F07-04: chỉ hủy được yêu cầu đang chờ. */
  static async cancelMine(postId: string, actor: Actor) {
    const r = await findRecruitmentOfPost(postId, actor);
    const existing = await prisma.joinRequest.findUnique({
      where: { recruitmentId_userId: { recruitmentId: r.id, userId: actor.userId } },
    });
    if (!existing) throw new NotFoundError(REQUEST_NOT_FOUND);
    if (existing.status !== 'PENDING') throw new ConflictError('Chỉ hủy được yêu cầu đang chờ duyệt.');
    await prisma.joinRequest.update({ where: { id: existing.id }, data: { status: 'CANCELLED' } });
  }

  /** BR-F07-12: chỉ owner xem danh sách yêu cầu của bài. */
  static async listForPost(postId: string, actor: Actor, query: ListJoinRequestsQuery) {
    const r = await findRecruitmentOfPost(postId, actor);
    if (r.ownerId !== actor.userId) throw new ForbiddenError('Chỉ chủ bài mới xem được danh sách yêu cầu.');
    const { limit, cursor } = pageQuery(query);
    const rows = await prisma.joinRequest.findMany({
      where: { recruitmentId: r.id, ...(query.status && { status: query.status }), ...cursor },
      include: requestInclude,
      orderBy: NEWEST_FIRST,
      take: limit + 1,
    });
    const page = toPage(rows, limit);
    return { items: page.items.map(toRequestView), nextCursor: page.nextCursor };
  }

  static async listMine(actor: Actor, query: ListJoinRequestsQuery) {
    const { limit, cursor } = pageQuery(query);
    const rows = await prisma.joinRequest.findMany({
      where: {
        userId: actor.userId,
        recruitment: { post: { deletedAt: null } },
        ...(query.status && { status: query.status }),
        ...cursor,
      },
      include: requestInclude,
      orderBy: NEWEST_FIRST,
      take: limit + 1,
    });
    const page = toPage(rows, limit);
    return { items: page.items.map(toRequestView), nextCursor: page.nextCursor };
  }

  /** Yêu cầu của bài còn tồn tại, người gọi là owner, yêu cầu đang chờ (BR-F07-05). */
  private static async findPendingForOwner(requestId: string, actor: Actor) {
    const request = await prisma.joinRequest.findFirst({
      where: { id: requestId, recruitment: { post: { deletedAt: null } } },
      include: { recruitment: { select: { ownerId: true, postId: true } } },
    });
    if (!request) throw new NotFoundError(REQUEST_NOT_FOUND);
    if (request.recruitment.ownerId !== actor.userId) throw new ForbiddenError('Chỉ chủ bài mới duyệt được yêu cầu.');
    if (request.status !== 'PENDING') throw new ConflictError('Yêu cầu này đã được xử lý.');
    return request;
  }

  static async accept(requestId: string, actor: Actor) {
    const request = await JoinRequestService.findPendingForOwner(requestId, actor);
    const result = await prisma.$transaction(async (tx) => {
      const added = await addMember(tx, request.recruitmentId, request.userId);
      await tx.joinRequest.update({
        where: { id: request.id },
        data: { status: 'ACCEPTED', decidedAt: new Date(), decidedById: actor.userId },
      });
      // Lời mời đang chờ của cùng người cho bài này không còn ý nghĩa.
      await tx.invitation.updateMany({
        where: { recruitmentId: request.recruitmentId, inviteeId: request.userId, status: 'PENDING' },
        data: { status: 'ACCEPTED', respondedAt: new Date() },
      });
      return added;
    });
    publishEvent({
      type: 'JOIN_REQUEST_ACCEPTED',
      to: request.userId,
      actorId: actor.userId,
      recruitmentId: request.recruitmentId,
      spaceId: result.spaceId,
    });
    const joinRequest = await prisma.joinRequest.findUniqueOrThrow({ where: { id: request.id }, include: requestInclude });
    return {
      spaceId: result.spaceId,
      spaceCreated: result.spaceCreated,
      recruitment: await recruitmentView(request.recruitmentId, actor.userId),
      joinRequest: toRequestView(joinRequest),
    };
  }

  static async reject(requestId: string, actor: Actor) {
    const request = await JoinRequestService.findPendingForOwner(requestId, actor);
    const row = await prisma.joinRequest.update({
      where: { id: request.id },
      data: { status: 'REJECTED', decidedAt: new Date(), decidedById: actor.userId },
      include: requestInclude,
    });
    publishEvent({ type: 'JOIN_REQUEST_REJECTED', to: request.userId, actorId: actor.userId, recruitmentId: request.recruitmentId });
    return toRequestView(row);
  }
}

// ---------- Lời mời ----------

export class InvitationService {
  /** BR-F07-06, BR-F07-07, BR-F07-13. */
  static async create(postId: string, actor: Actor, dto: CreateInvitationDto) {
    const r = await findRecruitmentOfPost(postId, actor);
    if (r.ownerId !== actor.userId) throw new ForbiddenError('Chỉ chủ bài mới mời được.');
    if (r.status !== 'RECRUITING') throw new ConflictError(JOIN_BLOCKER_MESSAGES.NOT_RECRUITING).withCode('NOT_RECRUITING');
    if (dto.inviteeId === actor.userId) throw new ConflictError('Bạn không thể tự mời chính mình.').withCode('OWNER');

    const invitee = await prisma.user.findUnique({ where: { id: dto.inviteeId }, select: { status: true } });
    if (!invitee || invitee.status !== 'ACTIVE') throw new NotFoundError('Không tìm thấy người được mời.');

    const state = membershipOf(r.space, dto.inviteeId);
    if (state === 'ACTIVE') throw new ConflictError('Người này đã là thành viên của nhóm.').withCode('ALREADY_MEMBER');
    if (state === 'BANNED') throw new ConflictError('Người này đã bị chặn khỏi nhóm.').withCode('BANNED');

    const pendingRequest = await prisma.joinRequest.findFirst({
      where: { recruitmentId: r.id, userId: dto.inviteeId, status: 'PENDING' },
    });
    if (pendingRequest) {
      throw new ConflictError('Người này đang xin tham gia bài của bạn. Hãy chấp nhận yêu cầu đó.').withCode('REQUEST_PENDING');
    }

    const existing = await prisma.invitation.findUnique({
      where: { recruitmentId_inviteeId: { recruitmentId: r.id, inviteeId: dto.inviteeId } },
    });
    if (existing?.status === 'PENDING') throw new ConflictError('Bạn đã mời người này rồi.').withCode('ALREADY_INVITED');

    const data = { inviterId: actor.userId, message: dto.message, status: 'PENDING' as const, respondedAt: null };
    const row = existing
      ? await prisma.invitation.update({ where: { id: existing.id }, data: { ...data, createdAt: new Date() }, include: invitationInclude })
      : await prisma.invitation.create({
          data: { ...data, recruitmentId: r.id, inviteeId: dto.inviteeId },
          include: invitationInclude,
        });
    publishEvent({ type: 'INVITATION_CREATED', to: dto.inviteeId, actorId: actor.userId, recruitmentId: r.id, invitationId: row.id });
    return toInvitationView(row);
  }

  /** Lời mời đang chờ mà người gọi được thao tác; người không liên quan nhận 404. */
  private static async findPending(invitationId: string, actor: Actor, as: 'owner' | 'invitee') {
    const invitation = await prisma.invitation.findFirst({
      where: { id: invitationId, recruitment: { post: { deletedAt: null } } },
      include: { recruitment: { select: { ownerId: true } } },
    });
    const allowed = as === 'owner' ? invitation?.recruitment.ownerId === actor.userId : invitation?.inviteeId === actor.userId;
    if (!invitation || !allowed) throw new NotFoundError(INVITATION_NOT_FOUND);
    if (invitation.status !== 'PENDING') throw new ConflictError('Lời mời này đã được xử lý.');
    return invitation;
  }

  static async cancel(invitationId: string, actor: Actor) {
    const invitation = await InvitationService.findPending(invitationId, actor, 'owner');
    await prisma.invitation.update({ where: { id: invitation.id }, data: { status: 'CANCELLED', respondedAt: new Date() } });
  }

  static async listMine(actor: Actor, query: ListInvitationsQuery) {
    const { limit, cursor } = pageQuery(query);
    const rows = await prisma.invitation.findMany({
      where: {
        inviteeId: actor.userId,
        recruitment: { post: { deletedAt: null } },
        ...(query.status && { status: query.status }),
        ...cursor,
      },
      include: invitationInclude,
      orderBy: NEWEST_FIRST,
      take: limit + 1,
    });
    const page = toPage(rows, limit);
    return { items: page.items.map(toInvitationView), nextCursor: page.nextCursor };
  }

  /** BR-F07-08: chấp nhận lời mời = được nhận vào nhóm như chấp nhận yêu cầu. */
  static async accept(invitationId: string, actor: Actor) {
    const invitation = await InvitationService.findPending(invitationId, actor, 'invitee');
    const result = await prisma.$transaction(async (tx) => {
      const added = await addMember(tx, invitation.recruitmentId, actor.userId);
      await tx.invitation.update({ where: { id: invitation.id }, data: { status: 'ACCEPTED', respondedAt: new Date() } });
      await tx.joinRequest.updateMany({
        where: { recruitmentId: invitation.recruitmentId, userId: actor.userId, status: 'PENDING' },
        data: { status: 'ACCEPTED', decidedAt: new Date(), decidedById: invitation.recruitment.ownerId },
      });
      return added;
    });
    publishEvent({
      type: 'INVITATION_ACCEPTED',
      to: invitation.recruitment.ownerId,
      actorId: actor.userId,
      recruitmentId: invitation.recruitmentId,
      spaceId: result.spaceId,
    });
    const row = await prisma.invitation.findUniqueOrThrow({ where: { id: invitation.id }, include: invitationInclude });
    return {
      spaceId: result.spaceId,
      spaceCreated: result.spaceCreated,
      recruitment: await recruitmentView(invitation.recruitmentId, actor.userId),
      invitation: toInvitationView(row),
    };
  }

  static async decline(invitationId: string, actor: Actor) {
    const invitation = await InvitationService.findPending(invitationId, actor, 'invitee');
    const row = await prisma.invitation.update({
      where: { id: invitation.id },
      data: { status: 'DECLINED', respondedAt: new Date() },
      include: invitationInclude,
    });
    return toInvitationView(row);
  }
}
