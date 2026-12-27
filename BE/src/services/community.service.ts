import { Prisma, Role } from '@prisma/client';
import { prisma } from '../db/client.js';
import {
  canReadChat,
  communityCreateRule,
  communityJoinBlocker,
  membershipOf,
  type ViewerSchool,
} from '../policies/community.policy.js';
import { can, canManageMember } from '../policies/group.policy.js';
import { ROOM_INCLUDE, toChatRoom } from '../utils/chat-room.js';
import { notifyUser } from './notification.service.js';
import { decodeCursor, parseLimit, toPage } from '../utils/cursor.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { normalizeSearch, nameKey } from '../utils/slug.js';
import { CHANNEL_FIELDS } from './channel.service.js';
import { reindexCommunity } from './search-index.js';
import { revokeChannels } from './realtime.js';
import { isSchoolVerified, schoolOf, verificationSelect } from './school-verification.service.js';
import type {
  CreateCommunityDto,
  ListCommunitiesQuery,
  ListMembersQuery,
  UpdateCommunityDto,
  UpdateMemberDto,
} from '../validations/community.validation.js';

export interface Actor {
  userId: string;
  role: Role;
}

const NOT_FOUND = 'Không tìm thấy cộng đồng.';

/** Khóa chống trùng: cùng loại + cùng trường + cùng tên = cùng slug → database từ chối (409). */
export function slugFor(c: { type: string; universityId?: string | null; name: string }): string {
  return `${c.type}:${c.universityId ?? ''}:${nameKey(c.name)}`;
}

/** Những gì cần đọc kèm để dựng CommunityView cho người đang xem. */
export function viewInclude(viewerId: string | null) {
  return {
    university: true,
    members: { where: { userId: viewerId ?? '' }, select: { status: true, role: true } },
    _count: { select: { members: { where: { status: 'ACTIVE' } }, posts: { where: { deletedAt: null } } } },
  } satisfies Prisma.CommunityInclude;
}

export type CommunityRow = Prisma.CommunityGetPayload<{ include: ReturnType<typeof viewInclude> }>;

/** Đúng shape communitySchema của FE, thêm status để người tạo biết còn chờ duyệt. */
export function toCommunityView(row: CommunityRow, viewer: ViewerSchool, pendingCount = 0) {
  const status = row.members[0]?.status ?? null;
  const joinBlocker = communityJoinBlocker(row, { ...viewer, status });
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    visibility: row.visibility,
    status: row.status,
    university: row.university && { id: row.university.id, shortName: row.university.id.toUpperCase() },
    subjectCode: row.subjectCode,
    description: row.description,
    memberCount: row._count.members,
    /** Số bài (không lộ nội dung): người chưa tham gia thấy ở màn khóa tab "Bài viết". */
    postCount: row._count.posts,
    membership: membershipOf(status),
    canJoin: joinBlocker === null,
    /** Lý do không tham gia được, để FE hiện đúng lời nhắc (ví dụ NOT_VERIFIED kèm nút "Xác minh ngay"). */
    joinBlocker,
    /** Vai trò của người xem khi đã là thành viên: FE dựa vào đây để hiện nút quản lý. */
    myRole: status === 'ACTIVE' ? (row.members[0]?.role ?? null) : null,
    /** Số yêu cầu đang chờ duyệt; chỉ người duyệt được mới nhận số thật, còn lại 0. */
    pendingCount,
  };
}

function findMember(communityId: string, userId: string) {
  return prisma.communityMember.findUnique({ where: { communityId_userId: { communityId, userId } } });
}

/** Chỉ ACTIVE mới có vai trò; PENDING, BANNED và người ngoài đều là null. */
async function roleIn(communityId: string, userId: string) {
  const member = await findMember(communityId, userId);
  return member?.status === 'ACTIVE' ? member.role : null;
}

/** Cộng đồng đã lưu trữ hoặc bị từ chối thì coi như không còn. */
async function findOpen(id: string) {
  const community = await prisma.community.findUnique({ where: { id } });
  if (!community || community.status === 'ARCHIVED' || community.status === 'REJECTED') {
    throw new NotFoundError(NOT_FOUND);
  }
  return community;
}

/** BR-F09-05: người mất quyền đọc chat cộng đồng bị đẩy khỏi mọi kênh đang mở. */
async function revokeCommunityChat(communityId: string, userId: string, reason: 'KICKED' | 'BANNED') {
  const channels = await prisma.channel.findMany({ where: { communityId }, select: { id: true } });
  revokeChannels(userId, channels.map((c) => c.id), reason);
}

/** Người này có thể vừa được trao quyền chủ (F15) sau bước kiểm tra: không xóa OWNER, để cộng đồng luôn có chủ. */
async function removeUnlessOwner(communityId: string, userId: string) {
  const { count } = await prisma.communityMember.deleteMany({ where: { communityId, userId, role: { not: 'OWNER' } } });
  if (count === 0) throw new ConflictError('Vai trò trong cộng đồng vừa thay đổi. Tải lại trang rồi thử lại.');
}

async function requireOwnerOrAdmin(communityId: string, actor: Actor) {
  if (actor.role === 'ADMIN') return;
  if (!can(await roleIn(communityId, actor.userId), 'group.update')) throw new ForbiddenError();
}

export class CommunityService {
  /** Lọc từ khóa trong bộ nhớ cho đơn giản; có hàng nghìn cộng đồng thì thêm cột searchText. */
  static async list(viewerId: string, query: ListCommunitiesQuery) {
    const mine = { userId: viewerId, status: 'ACTIVE' as const };
    const [rows, school] = await Promise.all([
      prisma.community.findMany({
        where: {
          status: 'ACTIVE',
          type: query.type,
          members: query.scope === 'joined' ? { some: mine } : { none: mine },
        },
        include: viewInclude(viewerId),
        orderBy: { name: 'asc' },
      }),
      schoolOf(viewerId),
    ]);
    const keyword = normalizeSearch(query.q);
    return rows
      .filter((r) => normalizeSearch(`${r.name} ${r.subjectCode ?? ''} ${r.university?.name ?? ''}`).includes(keyword))
      .slice(0, 100)
      .map((r) => toCommunityView(r, school));
  }

  static async create(actor: Actor, dto: CreateCommunityDto) {
    const school = await schoolOf(actor.userId);
    const rule = communityCreateRule(dto, { role: actor.role, ...school });
    if ('blocker' in rule) {
      throw rule.blocker === 'UNIVERSITY_ADMIN_ONLY'
        ? new ForbiddenError('Cộng đồng chung của trường do quản trị viên tạo.').withCode('UNIVERSITY_ADMIN_ONLY')
        : new ForbiddenError(
            'Bạn cần xác minh là sinh viên của trường này để tạo cộng đồng gắn với trường.',
          ).withCode('SCHOOL_NOT_VERIFIED');
    }
    const community = await prisma.community.create({
      data: {
        ...dto,
        slug: slugFor(dto),
        status: rule.status,
        createdById: actor.userId,
        members: { create: { userId: actor.userId, role: 'OWNER' } },
        channels: { create: { name: 'general', isDefault: true, createdById: actor.userId } },
      },
    });
    await reindexCommunity(community.id);
    return CommunityService.getView(community.id, actor);
  }

  /** Chưa duyệt thì chỉ chủ (theo vai trò, BR-F15-04) và Admin xem được; người khác nhận 404. */
  static async getView(id: string, viewer: Actor | null) {
    const viewerId = viewer?.userId ?? null;
    const [row, school] = await Promise.all([
      prisma.community.findUnique({ where: { id }, include: viewInclude(viewerId) }),
      schoolOf(viewerId),
    ]);
    const isOwner = row?.members[0]?.status === 'ACTIVE' && row.members[0].role === 'OWNER';
    const isInsider = isOwner || viewer?.role === 'ADMIN';
    if (!row || row.status === 'ARCHIVED' || (row.status !== 'ACTIVE' && !isInsider)) {
      throw new NotFoundError(NOT_FOUND);
    }
    const me = row.members[0];
    const pendingCount =
      me?.status === 'ACTIVE' && can(me.role, 'member.approve')
        ? await prisma.communityMember.count({ where: { communityId: id, status: 'PENDING' } })
        : 0;
    return toCommunityView(row, school, pendingCount);
  }

  static async update(id: string, actor: Actor, dto: UpdateCommunityDto) {
    const community = await findOpen(id);
    await requireOwnerOrAdmin(id, actor);
    if (dto.visibility === 'SCHOOL_ONLY' && !community.universityId) {
      throw new BadRequestError('Cộng đồng nội bộ trường cần gắn với một trường.', {
        visibility: 'Cộng đồng này không gắn với trường nào.',
      });
    }
    const slug = dto.name ? slugFor({ ...community, name: dto.name }) : undefined;
    await prisma.community.update({ where: { id }, data: { ...dto, slug } });
    await reindexCommunity(id);
    return CommunityService.getView(id, actor);
  }

    /** Phòng chat của cộng đồng. getView lo phần 404 cho cộng đồng bị ẩn. */
  static async getChatRoom(id: string, actor: Actor) {
    const view = await CommunityService.getView(id, actor);
    if (!canReadChat(view)) throw new ForbiddenError('Chỉ thành viên mới xem được nội dung cộng đồng này.');
    const [community, me] = await Promise.all([
      prisma.community.findUniqueOrThrow({ where: { id }, include: ROOM_INCLUDE }),
      prisma.communityMember.findUnique({ where: { communityId_userId: { communityId: id, userId: actor.userId } } }),
    ]);
    const viewerRole = me?.status === 'ACTIVE' ? me.role : null;
    return toChatRoom({
      id,
      kind: 'COMMUNITY',
      name: view.name,
      badge: { text: view.subjectCode ?? 'Cộng đồng', tone: 'solid' },
      subtitle: [view.university?.shortName, view.subjectCode].filter(Boolean).join(' • ') || 'Cộng đồng sở thích',
      description: view.description,
      channels: community.channels,
      memberCount: view.memberCount,
      members: community.members,
      viewerRole,
      canPost: viewerRole !== null && view.status === 'ACTIVE',
    });
  }

  /** Chủ và điều hành viên thêm kênh chat; tên trùng trong cùng cộng đồng → 409 (unique communityId + name). */
  static async createChannel(id: string, actor: Actor, name: string) {
    const community = await findOpen(id);
    if (community.status !== 'ACTIVE') throw new BadRequestError('Cộng đồng này chưa hoạt động.');
    if (!can(await roleIn(id, actor.userId), 'channel.create')) throw new ForbiddenError('Chỉ chủ hoặc điều hành viên được tạo kênh.');
    return prisma.channel.create({
      data: { communityId: id, name, createdById: actor.userId },
      select: CHANNEL_FIELDS,
    });
  }

  /** Không xóa cứng. Đổi slug để tên này dùng lại được. */
  static async archive(id: string, actor: Actor) {
    await findOpen(id);
    await requireOwnerOrAdmin(id, actor);
    await prisma.community.update({ where: { id }, data: { status: 'ARCHIVED', slug: `archived:${id}` } });
  }

  static async join(id: string, actor: Actor) {
    const [community, member, school] = await Promise.all([
      findOpen(id),
      findMember(id, actor.userId),
      schoolOf(actor.userId),
    ]);
    if (community.status !== 'ACTIVE') throw new NotFoundError(NOT_FOUND);
    if (member && member.status !== 'BANNED') throw new ConflictError('Bạn đã tham gia hoặc đang chờ duyệt.');

    const blocker = communityJoinBlocker(community, { ...school, status: member?.status ?? null });
    if (blocker === 'BANNED') throw new ForbiddenError('Bạn đã bị chặn khỏi cộng đồng này.');
    if (blocker === 'OTHER_SCHOOL') throw new ForbiddenError('Cộng đồng này chỉ dành cho sinh viên của trường.');
    if (blocker === 'NOT_VERIFIED') {
      throw new ForbiddenError('Hãy xác minh bạn là sinh viên của trường để tham gia cộng đồng này.').withCode(
        'SCHOOL_NOT_VERIFIED',
      );
    }

    const status = community.visibility === 'PRIVATE' ? 'PENDING' : 'ACTIVE';
    await prisma.communityMember.create({ data: { communityId: id, userId: actor.userId, status } });
    if (status === 'PENDING') {
      // Báo cho người duyệt được (chủ, điều hành viên); chạy nền, lỗi không làm hỏng việc xin vào.
      const managers = await prisma.communityMember.findMany({
        where: { communityId: id, status: 'ACTIVE', role: { in: ['OWNER', 'MODERATOR'] } },
        select: { userId: true },
      });
      for (const m of managers)
        notifyUser(m.userId, 'COMMUNITY_JOIN_REQUESTED', actor.userId, { communityId: id, groupName: community.name });
    }
    return CommunityService.getView(id, actor);
  }

  static async cancelJoinRequest(id: string, actor: Actor) {
    await findOpen(id);
    const { count } = await prisma.communityMember.deleteMany({
      where: { communityId: id, userId: actor.userId, status: 'PENDING' },
    });
    if (count === 0) throw new BadRequestError('Bạn không có yêu cầu nào đang chờ duyệt.');
    return CommunityService.getView(id, actor);
  }

  static async leave(id: string, actor: Actor) {
    await findOpen(id);
    const role = await roleIn(id, actor.userId);
    if (!role) throw new BadRequestError('Bạn không phải thành viên của cộng đồng này.');
    if (role === 'OWNER') throw new BadRequestError('Chủ cộng đồng không thể rời khỏi cộng đồng của mình. Hãy chuyển quyền chủ trước.');
    await removeUnlessOwner(id, actor.userId);
    return CommunityService.getView(id, actor);
  }

  static async listMembers(id: string, actor: Actor, query: ListMembersQuery) {
    await findOpen(id);
    const role = await roleIn(id, actor.userId);
    const allowed =
      query.status === 'PENDING'
        ? can(role, 'member.approve')
        : query.status === 'BANNED'
          ? can(role, 'member.ban')
          : role !== null;
    if (!allowed && actor.role !== 'ADMIN') throw new ForbiddenError();

    const limit = parseLimit(query.limit);
    const cursor = decodeCursor(query.cursor);
    const at = cursor && new Date(cursor.createdAt);
    const rows = await prisma.communityMember.findMany({
      where: {
        communityId: id,
        status: query.status,
        ...(query.q && { user: { fullName: { contains: query.q, mode: 'insensitive' as const } } }),
        ...(cursor && at ? { OR: [{ joinedAt: { lt: at } }, { joinedAt: at, userId: { lt: cursor.id } }] } : {}),
      },
      include: {
        user: { select: { fullName: true, universityId: true, ...verificationSelect, profile: { select: { avatarUrl: true } } } },
      },
      orderBy: [{ joinedAt: 'desc' }, { userId: 'desc' }],
      take: limit + 1,
    });
    // toPage cần { id, createdAt }: ở bảng này đó là userId và joinedAt.
    const page = toPage(rows.map((m) => ({ ...m, id: m.userId, createdAt: m.joinedAt })), limit);
    return {
      nextCursor: page.nextCursor,
      items: page.items.map((m) => ({
        id: m.userId,
        fullName: m.user.fullName,
        avatarUrl: m.user.profile?.avatarUrl ?? null,
        schoolVerified: isSchoolVerified(m.user),
        role: m.role,
        status: m.status,
        joinedAt: m.joinedAt,
      })),
    };
  }

  /** { status: 'ACTIVE' } = duyệt người đang chờ · { role } = đổi vai trò (chỉ Owner). */
  static async updateMember(id: string, targetId: string, actor: Actor, dto: UpdateMemberDto) {
    const community = await findOpen(id);
    const role = await roleIn(id, actor.userId);
    if (!role || !can(role, dto.role ? 'member.changeRole' : 'member.approve')) throw new ForbiddenError();

    const target = await findMember(id, targetId);
    const expected = dto.role ? 'ACTIVE' : 'PENDING';
    if (!target || target.status !== expected) throw new NotFoundError('Không tìm thấy thành viên phù hợp.');
    if (!canManageMember(role, target.role)) throw new ForbiddenError();

    const updated = await prisma.communityMember.update({
      where: { communityId_userId: { communityId: id, userId: targetId }, role: { not: 'OWNER' } },
      data: dto.role ? { role: dto.role } : { status: 'ACTIVE', joinedAt: new Date() },
    });
    if (!dto.role)
      notifyUser(targetId, 'COMMUNITY_JOIN_APPROVED', actor.userId, { communityId: id, groupName: community.name });
    return { id: updated.userId, role: updated.role, status: updated.status };
  }

  /** Kick thành viên, hoặc từ chối người đang chờ. Không dùng để gỡ chặn (BANNED). */
  static async kickMember(id: string, targetId: string, actor: Actor) {
    const community = await findOpen(id);
    const role = await roleIn(id, actor.userId);
    if (!role || !can(role, 'member.kick')) throw new ForbiddenError();

    const target = await findMember(id, targetId);
    if (!target || target.status === 'BANNED') throw new NotFoundError('Không tìm thấy thành viên phù hợp.');
    if (!canManageMember(role, target.role)) throw new ForbiddenError();
    await removeUnlessOwner(id, targetId);
    // Cộng đồng công khai vẫn cho người ngoài đọc chat, chỉ cộng đồng kín mới mất quyền.
    if (community.visibility === 'PRIVATE' && target.status === 'ACTIVE') await revokeCommunityChat(id, targetId, 'KICKED');
  }

  /**
   * BR-F03-16: chỉ chủ cộng đồng chặn được thành viên hoặc người đang chờ duyệt. Người bị chặn không thấy
   * cộng đồng như thành viên, không xin vào lại được, và bị đẩy khỏi chat ngay.
   */
  static async banMember(id: string, targetId: string, actor: Actor) {
    await findOpen(id);
    const role = await roleIn(id, actor.userId);
    if (!role || !can(role, 'member.ban')) throw new ForbiddenError('Chỉ chủ cộng đồng được chặn thành viên.');
    if (targetId === actor.userId) throw new BadRequestError('Bạn không thể tự chặn chính mình.');

    const target = await findMember(id, targetId);
    if (!target) throw new NotFoundError('Không tìm thấy thành viên phù hợp.');
    if (target.status === 'BANNED') throw new ConflictError('Người này đã bị chặn.');
    if (target.status === 'ACTIVE' && !canManageMember(role, target.role)) throw new ForbiddenError();

    await prisma.communityMember.update({
      where: { communityId_userId: { communityId: id, userId: targetId }, role: { not: 'OWNER' } },
      data: { status: 'BANNED', role: 'MEMBER' },
    });
    await revokeCommunityChat(id, targetId, 'BANNED');
  }

  /** Bỏ chặn = xóa bản ghi BANNED; người đó lại xin vào như người mới. */
  static async unbanMember(id: string, targetId: string, actor: Actor) {
    await findOpen(id);
    if (!can(await roleIn(id, actor.userId), 'member.ban')) throw new ForbiddenError('Chỉ chủ cộng đồng được bỏ chặn.');
    const { count } = await prisma.communityMember.deleteMany({
      where: { communityId: id, userId: targetId, status: 'BANNED' },
    });
    if (count === 0) throw new NotFoundError('Người này không bị chặn.');
  }
}