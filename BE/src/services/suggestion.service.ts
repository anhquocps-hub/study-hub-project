import type { Prisma, SkillLevel } from '@prisma/client';
import { prisma } from '../db/client.js';
import { matchProject, matchStudyGroup, type Match, type MatchPerson } from '../policies/match.policy.js';
import type { SuggestionQuery } from '../validations/suggestion.validation.js';
import type { Actor } from './community.service.js';
import { loadViewer, postInclude, visibleWhere } from './post.service.js';
import { skillsOf } from './search-index.js';
import { toGroupView } from './search.service.js';

/**
 * F16: gợi ý theo luật cố định (match.policy.ts), tính lại mỗi lần gọi.
 * Chấm điểm trong bộ nhớ thay vì lọc bằng cột `facets`: `facets` coi "NodeJS" và "Node.js" là hai kỹ năng khác nhau.
 */

/** Chỉ chấm các bài tuyển mới nhất, để thời gian trả lời không tăng theo số bài. */
const MAX_CANDIDATES = 300;

async function loadPerson(userId: string): Promise<MatchPerson> {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      universityId: true,
      profile: { select: { skills: true } },
      subjects: { select: { subject: { select: { nameKey: true } } } },
    },
  });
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

export class SuggestionService {
  static async groupsFor(actor: Actor, { limit }: SuggestionQuery) {
    const [viewer, me] = await Promise.all([loadViewer(actor), loadPerson(actor.userId)]);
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
}
