import type { Prisma, SkillLevel } from '@prisma/client';
import { prisma } from '../db/client.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { matchProject, matchStudyGroup, type Match, type MatchPerson } from '../policies/match.policy.js';
import type { SuggestionQuery } from '../validations/suggestion.validation.js';
import type { Actor } from './community.service.js';
import { findVisiblePost, loadViewer, postInclude, visibleWhere } from './post.service.js';
import { skillsOf } from './search-index.js';
import { personInclude, toGroupView, toPersonView } from './search.service.js';

/**
 * F16: gợi ý theo luật cố định (match.policy.ts), tính lại mỗi lần gọi.
 * Chấm điểm trong bộ nhớ thay vì lọc bằng cột `facets`: `facets` coi "NodeJS" và "Node.js" là hai kỹ năng khác nhau.
 */

/** Chỉ chấm các bài tuyển mới nhất, để thời gian trả lời không tăng theo số bài. */
const MAX_CANDIDATES = 300;

/** Số sinh viên tối đa được chấm cho một bài tuyển, người đăng ký mới nhất trước. */
const MAX_PEOPLE = 2000;

const matchPersonSelect = {
  universityId: true,
  profile: { select: { skills: true, majorId: true } },
  subjects: { select: { subject: { select: { nameKey: true } } } },
} satisfies Prisma.UserSelect;

function toMatchPerson(user: Prisma.UserGetPayload<{ select: typeof matchPersonSelect }>): MatchPerson {
  return {
    universityId: user.universityId,
    skills: skillsOf(user.profile?.skills).map(({ name, level }) => ({ name, level: level as SkillLevel | null })),
    subjectKeys: user.subjects.map(({ subject }) => subject.nameKey),
  };
}

/** BR-F16-08: bài đang tuyển mà người này còn xin vào được. */
function openTo(userId: string): Prisma.RecruitmentWhereInput {
  return {
    status: 'RECRUITING',
    ownerId: { not: userId },
    owner: { status: 'ACTIVE' },
    joinRequests: { none: { userId, status: { in: ['PENDING', 'REJECTED'] } } },
    invitations: { none: { inviteeId: userId, status: 'PENDING' } },
    // Bài chưa có Space (chưa nhận ai) vẫn phải được giữ lại
    NOT: { space: { members: { some: { userId, status: { in: ['ACTIVE', 'BANNED'] } } } } },
  };
}

/** BR-F16-09, BR-F16-10: sinh viên mà chủ bài còn mời được. */
function invitable(r: { id: string; ownerId: string; post: { communityId: string | null } }): Prisma.UserWhereInput {
  return {
    id: { not: r.ownerId },
    status: 'ACTIVE',
    role: 'USER',
    joinRequests: { none: { recruitmentId: r.id, status: { in: ['PENDING', 'REJECTED'] } } },
    receivedInvitations: { none: { recruitmentId: r.id, status: { in: ['PENDING', 'DECLINED'] } } },
    spaceMemberships: { none: { space: { recruitmentId: r.id }, status: { in: ['ACTIVE', 'BANNED'] } } },
    ...(r.post.communityId && { communityMemberships: { some: { communityId: r.post.communityId, status: 'ACTIVE' } } }),
  };
}

export class SuggestionService {
  static async groupsFor(actor: Actor, { limit }: SuggestionQuery) {
    const [viewer, user] = await Promise.all([
      loadViewer(actor),
      prisma.user.findUniqueOrThrow({ where: { id: actor.userId }, select: matchPersonSelect }),
    ]);
    const me = toMatchPerson(user);
    const missing: ('SKILLS' | 'SUBJECTS')[] = [];
    if (me.skills.length === 0) missing.push('SKILLS');
    if (me.subjectKeys.length === 0) missing.push('SUBJECTS');
    if (missing.length === 2) return { items: [], missing };

    const candidates = await prisma.recruitment.findMany({
      where: { ...openTo(actor.userId), post: visibleWhere(viewer) },
      select: {
        postId: true,
        owner: { select: { universityId: true } },
        project: { select: { techStack: true, levels: true } },
        studyGroup: { select: { universityId: true, subject: { select: { nameKey: true, name: true } } } },
      },
      orderBy: [{ post: { createdAt: 'desc' } }, { postId: 'desc' }],
      take: MAX_CANDIDATES,
    });

    const top = candidates
      .map(({ postId, owner, project, studyGroup }) => {
        let match: Match | null = null;
        if (project) match = matchProject(me, { ...project, universityId: owner.universityId });
        else if (studyGroup) match = matchStudyGroup(me, studyGroup);
        return { postId, match };
      })
      .filter((c): c is { postId: string; match: Match } => c.match !== null)
      // sort giữ nguyên thứ tự khi bằng điểm, nên bài mới hơn vẫn đứng trước (BR-F16-04)
      .sort((a, b) => b.match.score - a.match.score)
      .slice(0, limit);

    const rows = await prisma.post.findMany({
      where: { id: { in: top.map((c) => c.postId) } },
      include: postInclude(actor.userId),
    });
    const rowOf = new Map(rows.map((row) => [row.id, row]));
    const items = top.flatMap(({ postId, match }) => {
      const row = rowOf.get(postId); // bài có thể vừa bị xóa giữa hai truy vấn
      return row?.recruitment ? [{ group: toGroupView(row, actor.userId), ...match }] : [];
    });
    return { items, missing };
  }

  static async membersFor(postId: string, actor: Actor, { limit }: SuggestionQuery) {
    const viewer = await loadViewer(actor);
    await findVisiblePost(postId, viewer);
    const r = await prisma.recruitment.findUnique({
      where: { postId },
      select: {
        id: true,
        ownerId: true,
        status: true,
        post: { select: { communityId: true } },
        owner: { select: { universityId: true, profile: { select: { majorId: true } } } },
        project: { select: { techStack: true, levels: true } },
        studyGroup: { select: { universityId: true, subject: { select: { nameKey: true, name: true } } } },
      },
    });
    if (!r) throw new NotFoundError('Bài viết này không phải bài tuyển.');
    if (r.ownerId !== actor.userId) throw new ForbiddenError('Chỉ chủ bài mới xem được đồng đội phù hợp.');
    if (r.status !== 'RECRUITING') return { items: [] };
    const { project, studyGroup } = r;

    const people = await prisma.user.findMany({
      where: {
        ...invitable(r),
        // Nhóm học bắt buộc cùng môn (BR-F16-01) nên lọc luôn ở database
        ...(studyGroup && { subjects: { some: { subject: { nameKey: studyGroup.subject.nameKey } } } }),
      },
      select: { id: true, ...matchPersonSelect },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MAX_PEOPLE,
    });
    const matched = people.flatMap((user) => {
      const person = toMatchPerson(user);
      let match: Match | null = null;
      if (project) match = matchProject(person, { ...project, universityId: r.owner.universityId });
      else if (studyGroup) match = matchStudyGroup(person, studyGroup);
      return match ? [{ id: user.id, majorId: user.profile?.majorId ?? null, match }] : [];
    });

    const seekingPosts = await prisma.post.findMany({
      where: { AND: [visibleWhere(viewer), { type: 'FIND_PROJECT', authorId: { in: matched.map((m) => m.id) } }] },
      select: { authorId: true },
      distinct: ['authorId'],
    });
    const seeking = new Set(seekingPosts.map((p) => p.authorId));
    const ownerMajor = r.owner.profile?.majorId ?? null;
    const sameMajor = (majorId: string | null) => ownerMajor !== null && majorId === ownerMajor;

    // BR-F16-04: điểm, rồi đang tìm project, rồi cùng ngành với chủ bài, rồi id
    const top = matched
      .sort(
        (a, b) =>
          b.match.score - a.match.score ||
          Number(seeking.has(b.id)) - Number(seeking.has(a.id)) ||
          Number(sameMajor(b.majorId)) - Number(sameMajor(a.majorId)) ||
          (a.id < b.id ? -1 : 1),
      )
      .slice(0, limit);

    const rows = await prisma.user.findMany({ where: { id: { in: top.map((m) => m.id) } }, include: personInclude });
    const rowOf = new Map(rows.map((row) => [row.id, row]));
    const items = top.flatMap(({ id, match }) => {
      const row = rowOf.get(id);
      return row ? [{ person: toPersonView(row), ...match, seekingProject: seeking.has(id) }] : [];
    });
    return { items };
  }
}
