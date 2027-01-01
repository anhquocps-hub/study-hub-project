import { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import { spaceNameFor } from '../policies/recruitment.policy.js';
import { afterCursor, decodeCursor, NEWEST_FIRST, parseLimit, toPage } from '../utils/cursor.js';
import { nameKey } from '../utils/slug.js';
import type { SearchFilters, SearchQuery, SearchTab } from '../validations/search.validation.js';
import type { Actor } from './community.service.js';
import { toCommunityView, viewInclude } from './community.service.js';
import { loadViewer, postInclude, toPostView, visibleWhere, type PostRow, type Viewer } from './post.service.js';
import { searchTextOf, searchWords, skillFacet } from './search-index.js';
import { isSchoolVerified, verificationSelect } from './school-verification.service.js';

/**
 * F06: tìm Bài viết / Người / Cộng đồng / Nhóm (PRD mục 27).
 * Từ khóa và tên giảng viên so trên chữ đã bỏ dấu (search-index.ts); kỹ năng, vai trò, trình độ so khóa chính xác.
 * Sắp xếp mới nhất trước, phân trang bằng cursor (createdAt, id) như bảng tin.
 */

/** Bộ lọc nào áp dụng cho tab nào; bộ lọc khác bị bỏ qua (giống TAB_FILTERS của FE). */
const TAB_FILTERS: Record<SearchTab, (keyof SearchFilters)[]> = {
  posts: ['universityId', 'majorId', 'subject', 'classCode', 'lecturer', 'term', 'skill', 'technology', 'role', 'level', 'postType', 'status'],
  people: ['universityId', 'majorId', 'subject', 'skill', 'technology', 'level'],
  communities: ['universityId', 'subject'],
  groups: ['universityId', 'majorId', 'subject', 'classCode', 'lecturer', 'term', 'skill', 'technology', 'role', 'level', 'status'],
};

function filtersFor(tab: SearchTab, query: SearchQuery): SearchFilters {
  const result: Record<string, string> = {};
  for (const key of TAB_FILTERS[tab]) {
    const value = query[key];
    if (value) result[key] = value;
  }
  return result as SearchFilters;
}

const wordsWhere = (words: string[]) => words.map((w) => ({ searchText: { contains: w } }));

/** Môn: theo tên không dấu ("co so du lieu", "database") hoặc đúng mã môn ("IT204"). */
function subjectWhere(subject: string): Prisma.SubjectWhereInput {
  return { OR: [{ nameKey: { contains: nameKey(subject) } }, { code: { equals: subject, mode: 'insensitive' } }] };
}

// ---------- Bài viết và nhóm ----------

function postWhere(viewer: Viewer, words: string[], f: SearchFilters): Prisma.PostWhereInput[] {
  const where: Prisma.PostWhereInput[] = [visibleWhere(viewer), ...wordsWhere(words)];
  const sg = (studyGroup: Prisma.StudyGroupDetailWhereInput): Prisma.PostWhereInput => ({ recruitment: { studyGroup } });

  if (f.universityId) {
    where.push({
      OR: [sg({ universityId: f.universityId }), { author: { universityId: f.universityId } }, { community: { universityId: f.universityId } }],
    });
  }
  if (f.majorId) where.push({ OR: [sg({ majorId: f.majorId }), { author: { profile: { majorId: f.majorId } } }] });
  if (f.subject) {
    where.push({
      OR: [
        sg({ subject: subjectWhere(f.subject) }),
        { tagKeys: { has: f.subject.toLowerCase() } },
        { community: { subjectCode: { equals: f.subject, mode: 'insensitive' } } },
      ],
    });
  }
  if (f.classCode) where.push(sg({ classCode: { contains: f.classCode, mode: 'insensitive' } }));
  if (f.lecturer) where.push(sg({ teacherKey: { contains: searchTextOf([f.lecturer]) } }));
  if (f.term) {
    const [academicYear, semester] = f.term.split(':') as [string, 'HK1' | 'HK2' | 'HE'];
    where.push(sg({ academicYear, semester }));
  }
  if (f.skill) where.push({ facets: { has: skillFacet(f.skill) } });
  if (f.technology) where.push({ facets: { has: skillFacet(f.technology) } });
  if (f.role) where.push({ facets: { has: `role:${f.role}` } });
  if (f.level) where.push({ facets: { has: `level:${f.level}` } });
  if (f.postType) where.push({ type: f.postType });
  if (f.status) where.push({ recruitment: { status: f.status } });
  return where;
}

/** Nhóm = bài tuyển (FIND_TEAMMATE, FIND_STUDY_GROUP) cùng Space của nó (PRD mục 21–22). */
const groupWhere: Prisma.PostWhereInput = { recruitment: { isNot: null } };

export function toGroupView(row: PostRow, viewerId: string) {
  const post = toPostView(row, viewerId);
  const r = post.recruitment!;
  const sg = r.studyGroup;
  const lookingFor = r.project
    ? r.project.roles.map((role) => (role.count > 1 ? `${role.role} ×${role.count}` : role.role))
    : sg?.goal
      ? [sg.goal]
      : [];
  return {
    id: r.id,
    postId: post.id,
    /** Chỉ owner và thành viên thấy (BR-F07-12). */
    spaceId: r.spaceId,
    name: spaceNameFor({ project: r.project, studyGroup: sg && { subjectName: sg.subjectName, classCode: sg.classCode } }),
    kind: r.kind === 'PROJECT' ? ('PROJECT' as const) : ('STUDY' as const),
    status: r.status,
    // BR-F05-12: hiện số người có cộng owner, khớp với thẻ bài
    memberCount: r.acceptedCount + 1,
    maxMembers: r.maxMembers + 1,
    subject: sg?.subjectName ?? null,
    university: sg?.universityName || post.author.universityName,
    lookingFor,
    isMember: r.viewer.isOwner || r.viewer.isMember,
  };
}

// ---------- Người ----------

export const personInclude = {
  university: { select: { id: true } },
  ...verificationSelect,
  profile: { select: { avatarUrl: true, cohort: true, bio: true, skills: true, major: { select: { name: true } } } },
} satisfies Prisma.UserInclude;

type PersonRow = Prisma.UserGetPayload<{ include: typeof personInclude }>;

function personWhere(words: string[], f: SearchFilters): Prisma.UserWhereInput[] {
  const where: Prisma.UserWhereInput[] = [{ status: 'ACTIVE', role: 'USER' }, ...wordsWhere(words)];
  if (f.universityId) where.push({ universityId: f.universityId });
  if (f.majorId) where.push({ profile: { majorId: f.majorId } });
  if (f.subject) where.push({ subjects: { some: { subject: subjectWhere(f.subject) } } });
  const skills = [f.skill, f.technology].filter((s): s is string => Boolean(s));
  // Có kỹ năng + trình độ: trình độ phải là của chính kỹ năng đó.
  for (const s of skills) where.push({ facets: { has: f.level ? `${skillFacet(s)}@${f.level}` : skillFacet(s) } });
  if (f.level && !skills.length) where.push({ facets: { has: `level:${f.level}` } });
  return where;
}

export function toPersonView(row: PersonRow) {
  const skills = Array.isArray(row.profile?.skills)
    ? row.profile.skills
        .map((s) => (typeof s === 'string' ? s : s && typeof s === 'object' && !Array.isArray(s) ? String(s.name ?? '') : ''))
        .filter(Boolean)
    : [];
  const headline = row.profile?.bio.split('\n')[0]?.trim().slice(0, 140) || null;
  return {
    id: row.id,
    fullName: row.fullName,
    avatarUrl: row.profile?.avatarUrl ?? null,
    university: row.university ? row.university.id.toUpperCase() : null,
    schoolVerified: isSchoolVerified(row),
    major: row.profile?.major?.name ?? null,
    cohort: row.profile?.cohort ?? null,
    /** Hồ sơ chưa có vai trò (F02); để null cho tới khi có. */
    role: null,
    skills,
    headline,
  };
}

// ---------- Cộng đồng ----------

function communityWhere(words: string[], f: SearchFilters): Prisma.CommunityWhereInput[] {
  const where: Prisma.CommunityWhereInput[] = [{ status: 'ACTIVE' }, ...wordsWhere(words)];
  if (f.universityId) where.push({ universityId: f.universityId });
  if (f.subject) {
    where.push({
      OR: [{ subjectCode: { equals: f.subject, mode: 'insensitive' } }, { searchText: { contains: searchTextOf([f.subject]) } }],
    });
  }
  return where;
}

// ---------- Ghép lại ----------

export class SearchService {
  static async search(actor: Actor, query: SearchQuery) {
    const viewer = await loadViewer(actor);
    const words = searchWords(query.q);
    const limit = parseLimit(query.limit);
    const cursor = afterCursor(decodeCursor(query.cursor));

    const where = {
      posts: { AND: postWhere(viewer, words, filtersFor('posts', query)) },
      groups: { AND: [...postWhere(viewer, words, filtersFor('groups', query)), groupWhere] },
      people: { AND: personWhere(words, filtersFor('people', query)) },
      communities: { AND: communityWhere(words, filtersFor('communities', query)) },
    };

    const [posts, people, communities, groups] = await Promise.all([
      prisma.post.count({ where: where.posts }),
      prisma.user.count({ where: where.people }),
      prisma.community.count({ where: where.communities }),
      prisma.post.count({ where: where.groups }),
    ]);
    const counts = { posts, people, communities, groups };
    const page = { orderBy: NEWEST_FIRST, take: limit + 1 };

    switch (query.tab) {
      case 'people': {
        const rows = await prisma.user.findMany({ where: { AND: [where.people, cursor] }, include: personInclude, ...page });
        const result = toPage(rows, limit);
        return { items: result.items.map(toPersonView), nextCursor: result.nextCursor, counts };
      }
      case 'communities': {
        const rows = await prisma.community.findMany({ where: { AND: [where.communities, cursor] }, include: viewInclude(actor.userId), ...page });
        const result = toPage(rows, limit);
        return { items: result.items.map((r) => toCommunityView(r, { universityId: viewer.universityId, schoolVerified: viewer.schoolVerified, isAdmin: viewer.role === 'ADMIN' })), nextCursor: result.nextCursor, counts };
      }
      case 'groups':
      case 'posts': {
        const rows = await prisma.post.findMany({ where: { AND: [where[query.tab], cursor] }, include: postInclude(actor.userId), ...page });
        const result = toPage(rows, limit);
        const toView = query.tab === 'groups' ? toGroupView : toPostView;
        return { items: result.items.map((r) => toView(r, actor.userId)), nextCursor: result.nextCursor, counts };
      }
    }
  }
}
