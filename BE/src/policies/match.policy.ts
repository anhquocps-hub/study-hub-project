import type { SkillLevel } from '@prisma/client';
import { normalizeSearch } from '../utils/slug.js';

/**
 * F16: chấm điểm mức phù hợp giữa một sinh viên và một bài tuyển (specs/F16-goi-y-phu-hop).
 * Dùng chung cho cả hai hướng (nhóm cho tôi, đồng đội cho nhóm tôi) nên cùng một cặp luôn ra cùng điểm.
 */

/** Trọng số. Mỗi loại bài cộng lại đúng 100. */
const PROJECT_WEIGHTS = { skills: 70, level: 15, university: 15 };
const STUDY_WEIGHTS = { subject: 75, university: 25 };
/** BR-F16-03 */
const MIN_SCORE = 25;
const HIGH_SCORE = 70;

const LEVEL_RANK: Record<SkillLevel, number> = { BEGINNER: 1, INTERMEDIATE: 2, ADVANCED: 3 };

/** Tên gọi khác của cùng một kỹ năng, viết ở dạng đã qua bước chuẩn hóa của skillKey. */
const SKILL_ALIASES = new Map([
  ['node', 'nodejs'],
  ['reactjs', 'react'],
  ['postgres', 'postgresql'],
  ['ts', 'typescript'],
  ['js', 'javascript'],
  ['golang', 'go'],
  ['dotnet', 'net'],
]);

/** BR-F16-05: "Node.js", "NodeJS" và "node" là một; giữ + và # để C, C++, C# khác nhau. */
export function skillKey(name: string): string {
  const key = normalizeSearch(name).replace(/[\s._-]+/g, '');
  return SKILL_ALIASES.get(key) ?? key;
}

export interface MatchPerson {
  universityId: string | null;
  /** level null: dữ liệu cũ chưa có trình độ. */
  skills: { name: string; level: SkillLevel | null }[];
  /** Subject.nameKey của các môn đang học. Mỗi trường có bản ghi môn riêng nên so theo tên. */
  subjectKeys: string[];
}

export interface MatchProject {
  techStack: string[];
  levels: SkillLevel[];
  /** Trường của chủ bài. */
  universityId: string | null;
}

export interface MatchStudyGroup {
  subject: { nameKey: string; name: string };
  universityId: string | null;
}

export type MatchReason =
  | { type: 'SKILLS'; matched: string[]; total: number }
  | { type: 'LEVEL' }
  | { type: 'SUBJECT'; name: string }
  | { type: 'UNIVERSITY'; name: string };

export type MatchFit = 'HIGH' | 'MEDIUM';

export interface Match {
  /** 0–100, đã làm tròn. */
  score: number;
  fit: MatchFit;
  reasons: MatchReason[];
}

interface Criterion {
  weight: number;
  /** 0–1; null = bài không ghi tiêu chí này. */
  ratio: number | null;
}

/** BR-F16-02, BR-F16-03: bỏ tiêu chí bài không ghi khỏi cả tử và mẫu; dưới ngưỡng thì null. */
function toMatch(criteria: Criterion[], reasons: MatchReason[]): Match | null {
  let earned = 0;
  let possible = 0;
  for (const { weight, ratio } of criteria) {
    if (ratio === null) continue;
    earned += weight * ratio;
    possible += weight;
  }
  const score = Math.round((earned * 100) / possible);
  if (score < MIN_SCORE) return null;
  return { score, fit: score >= HIGH_SCORE ? 'HIGH' : 'MEDIUM', reasons };
}

function universityCriterion(weight: number, wanted: string | null, person: MatchPerson, reasons: MatchReason[]): Criterion {
  if (!wanted) return { weight, ratio: null };
  if (wanted !== person.universityId) return { weight, ratio: 0 };
  reasons.push({ type: 'UNIVERSITY', name: wanted.toUpperCase() });
  return { weight, ratio: 1 };
}

/** null = không gợi ý: không khớp kỹ năng nào (BR-F16-01) hoặc dưới ngưỡng. */
export function matchProject(person: MatchPerson, project: MatchProject): Match | null {
  // Kỹ năng ghi trùng thì lấy trình độ cao nhất
  const levelOf = new Map<string, number>();
  for (const { name, level } of person.skills) {
    const key = skillKey(name);
    if (key) levelOf.set(key, Math.max(levelOf.get(key) ?? 0, level ? LEVEL_RANK[level] : 0));
  }
  // "Node" và "NodeJS" trong cùng một bài chỉ tính một lần, giữ cách viết đầu tiên
  const wanted = new Map<string, string>();
  for (const name of project.techStack) {
    const key = skillKey(name);
    if (key && !wanted.has(key)) wanted.set(key, name);
  }
  const matched = [...wanted].filter(([key]) => levelOf.has(key));
  if (matched.length === 0) return null;

  const reasons: MatchReason[] = [{ type: 'SKILLS', matched: matched.map(([, name]) => name), total: wanted.size }];

  let levelRatio: number | null = null;
  if (project.levels.length > 0) {
    // Giỏi hơn mức bài cần vẫn là phù hợp, nên chỉ so với mức thấp nhất
    const lowest = Math.min(...project.levels.map((level) => LEVEL_RANK[level]));
    levelRatio = matched.filter(([key]) => levelOf.get(key)! >= lowest).length / matched.length;
    if (levelRatio === 1) reasons.push({ type: 'LEVEL' }); // BR-F16-06
  }

  return toMatch(
    [
      { weight: PROJECT_WEIGHTS.skills, ratio: matched.length / wanted.size },
      { weight: PROJECT_WEIGHTS.level, ratio: levelRatio },
      universityCriterion(PROJECT_WEIGHTS.university, project.universityId, person, reasons),
    ],
    reasons,
  );
}

/** null = không gợi ý: không học môn của nhóm (BR-F16-01). */
export function matchStudyGroup(person: MatchPerson, group: MatchStudyGroup): Match | null {
  if (!person.subjectKeys.includes(group.subject.nameKey)) return null;
  const reasons: MatchReason[] = [{ type: 'SUBJECT', name: group.subject.name }];
  return toMatch(
    [
      { weight: STUDY_WEIGHTS.subject, ratio: 1 },
      universityCriterion(STUDY_WEIGHTS.university, group.universityId, person, reasons),
    ],
    reasons,
  );
}
