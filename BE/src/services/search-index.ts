import { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import { normalizeSearch } from '../utils/slug.js';

/**
 * F06: dựng cột `search_text` / `skill_keys` cho bài viết, người dùng và cộng đồng.
 * Chữ đã bỏ dấu, viết thường, nên `contains` thường của Postgres là tìm không dấu (AC-F06-02).
 * Mọi chỗ ghi dữ liệu liên quan phải gọi hàm reindex tương ứng sau khi ghi xong.
 */

type Db = Prisma.TransactionClient | typeof prisma;

/** Ghép các mảnh chữ thành một chuỗi tìm kiếm, bỏ mảnh rỗng, gộp khoảng trắng. */
export function searchTextOf(parts: (string | null | undefined)[]): string {
  return normalizeSearch(parts.filter(Boolean).join(' ')).replace(/\s+/g, ' ');
}

export const SEARCH_ROLES = ['FRONTEND', 'BACKEND', 'FULLSTACK', 'MOBILE', 'UI_UX', 'DATA_AI', 'TESTER'] as const;
export type SearchRole = (typeof SEARCH_ROLES)[number];

/** Vai trò gõ tự do ("Backend .NET", "UI/UX Designer") → nhóm vai trò của bộ lọc. Không đoán được thì null. */
export function roleOf(text: string): SearchRole | null {
  const t = normalizeSearch(text);
  if (/full.?stack/.test(t)) return 'FULLSTACK';
  if (/front.?end|\bfe\b/.test(t)) return 'FRONTEND';
  if (/back.?end|\bbe\b|server|api/.test(t)) return 'BACKEND';
  if (/mobile|android|\bios\b|flutter|react native/.test(t)) return 'MOBILE';
  if (/\bui\b|\bux\b|design/.test(t)) return 'UI_UX';
  if (/data|\bai\b|\bml\b|machine learning|hoc may/.test(t)) return 'DATA_AI';
  if (/test|\bqa\b|kiem thu/.test(t)) return 'TESTER';
  return null;
}

/**
 * Khóa lọc chính xác cho cột `facets`: "skill:react", "role:FRONTEND", "level:BEGINNER".
 * Kỹ năng không dấu, viết thường; "React" và "react " là một.
 */
export function facetsOf(input: { skills?: (string | null | undefined)[]; roles?: (string | null | undefined)[]; levels?: (string | null | undefined)[] }) {
  const keys = new Set<string>();
  for (const name of input.skills ?? []) {
    const key = normalizeSearch(name ?? '');
    if (key) keys.add(skillFacet(key));
  }
  for (const text of input.roles ?? []) {
    const role = text ? roleOf(text) : null;
    if (role) keys.add(`role:${role}`);
  }
  for (const level of input.levels ?? []) if (level) keys.add(`level:${level}`);
  return [...keys];
}

export const skillFacet = (name: string) => `skill:${normalizeSearch(name)}`;

/** Từ khóa người dùng gõ → các từ phải cùng có mặt. "  Cơ  sở " → ["co", "so"]. */
export function searchWords(q: string | undefined): string[] {
  return normalizeSearch(q ?? '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 8);
}

/** Skill trong profile / seeking lưu dạng [{ name, level }] hoặc ["React"] (dữ liệu cũ). */
export function skillsOf(json: Prisma.JsonValue | null | undefined): { name: string; level: string | null }[] {
  if (!Array.isArray(json)) return [];
  return json
    .map((s) =>
      typeof s === 'string'
        ? { name: s, level: null }
        : s && typeof s === 'object' && !Array.isArray(s) && typeof s.name === 'string'
          ? { name: s.name, level: typeof s.level === 'string' ? s.level : null }
          : null,
    )
    .filter((s): s is { name: string; level: string | null } => s !== null && s.name.trim() !== '');
}

function stringList(json: Prisma.JsonValue | null | undefined): string[] {
  return Array.isArray(json) ? json.filter((s): s is string => typeof s === 'string') : [];
}

export async function reindexPost(postId: string, db: Db = prisma) {
  const post = await db.post.findUnique({
    where: { id: postId },
    include: {
      recruitment: { include: { project: true, studyGroup: { include: { subject: true, university: true, major: true } } } },
      seeking: true,
    },
  });
  if (!post) return;
  const project = post.recruitment?.project;
  const sg = post.recruitment?.studyGroup;
  const roles = (project?.roles as { role?: string }[] | undefined)?.map((r) => r.role ?? '') ?? [];
  const seeking = skillsOf(post.seeking?.skills);
  const seekingSkills = seeking.map((x) => x.name);
  await db.post.update({
    where: { id: postId },
    data: {
      searchText: searchTextOf([
        post.title,
        post.content,
        ...post.tags,
        project?.projectName,
        ...(project?.techStack ?? []),
        ...roles,
        project?.duration,
        sg?.subject.name,
        sg?.subject.code,
        sg?.classCode,
        sg?.teacher,
        sg?.university?.name,
        sg?.university?.id,
        sg?.major?.name,
        sg?.goal,
        ...seekingSkills,
        post.seeking?.desiredRole,
      ]),
      facets: facetsOf({
        skills: [...post.tags, ...(project?.techStack ?? []), ...seekingSkills],
        roles: [...roles, post.seeking?.desiredRole],
        levels: [...(project?.levels ?? []), ...seeking.map((x) => x.level)],
      }),
    },
  });
}

export async function reindexUser(userId: string, db: Db = prisma) {
  const user = await db.user.findUnique({
    where: { id: userId },
    include: { university: true, profile: { include: { major: true } } },
  });
  if (!user) return;
  const skills = skillsOf(user.profile?.skills);
  await db.user.update({
    where: { id: userId },
    data: {
      searchText: searchTextOf([
        user.fullName,
        user.university?.name,
        user.university?.id,
        user.profile?.major?.name,
        user.profile?.cohort,
        ...skills.map((x) => x.name),
        ...stringList(user.profile?.interests),
        user.profile?.bio,
      ]),
      // Người: mức trình độ đi kèm từng kỹ năng, nên lọc "React + Advanced" là "skill:react@ADVANCED".
      facets: [
        ...facetsOf({ skills: skills.map((x) => x.name), levels: skills.map((x) => x.level) }),
        ...skills.filter((x) => x.level).map((x) => `${skillFacet(x.name)}@${x.level}`),
      ],
    },
  });
}

export async function reindexCommunity(communityId: string, db: Db = prisma) {
  const community = await db.community.findUnique({ where: { id: communityId }, include: { university: true } });
  if (!community) return;
  await db.community.update({
    where: { id: communityId },
    data: {
      searchText: searchTextOf([
        community.name,
        community.description,
        community.subjectCode,
        community.university?.name,
        community.university?.id,
      ]),
    },
  });
}

/**
 * Dựng lại chỉ mục cho dữ liệu cũ (tạo trước F06 hoặc chèn thẳng vào DB): bản ghi nào `search_text` còn rỗng.
 * Chạy khi server khởi động và cuối seed; `all = true` thì dựng lại hết (`npm run db:reindex`).
 */
export async function reindexMissing(all = false) {
  const where = all ? {} : { searchText: '' };
  const [posts, users, communities] = await Promise.all([
    prisma.post.findMany({ where, select: { id: true } }),
    prisma.user.findMany({ where, select: { id: true } }),
    prisma.community.findMany({ where, select: { id: true } }),
  ]);
  for (const p of posts) await reindexPost(p.id);
  for (const u of users) await reindexUser(u.id);
  for (const c of communities) await reindexCommunity(c.id);

  const teachers = await prisma.studyGroupDetail.findMany({
    where: all ? { teacher: { not: null } } : { teacher: { not: null }, teacherKey: null },
    select: { recruitmentId: true, teacher: true },
  });
  for (const t of teachers) {
    await prisma.studyGroupDetail.update({
      where: { recruitmentId: t.recruitmentId },
      data: { teacherKey: searchTextOf([t.teacher]) },
    });
  }
  return { posts: posts.length, users: users.length, communities: communities.length, teachers: teachers.length };
}
