import { z } from 'zod';
import { SEARCH_ROLES } from '../services/search-index.js';

/** Ô lọc chữ: cắt khoảng trắng, chuỗi rỗng coi như không lọc. */
const text = z
  .string()
  .trim()
  .max(120, 'Tối đa 120 ký tự.')
  .optional()
  .transform((v) => v || undefined);

export const SEARCH_TABS = ['posts', 'people', 'communities', 'groups'] as const;
export type SearchTab = (typeof SEARCH_TABS)[number];

/** GET /search: tham số giống FE/src/features/search/model/search-schemas.ts. */
export const searchQuery = z.object({
  tab: z.enum(SEARCH_TABS).default('posts'),
  q: text,
  universityId: text,
  majorId: text,
  subject: text,
  classCode: text,
  lecturer: text,
  /** "2026-2027:HK1" */
  term: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{4}:(HK1|HK2|HE)$/, 'Học kỳ có dạng 2026-2027:HK1.')
    .optional(),
  skill: text,
  technology: text,
  role: z.enum(SEARCH_ROLES).optional(),
  level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(),
  postType: z.enum(['GENERAL', 'QUESTION', 'FIND_TEAMMATE', 'FIND_PROJECT', 'FIND_STUDY_GROUP']).optional(),
  status: z.enum(['RECRUITING', 'FULL', 'CLOSED']).optional(),
  cursor: z.string().optional(),
  limit: z.string().optional(),
});

export type SearchQuery = z.output<typeof searchQuery>;
export type SearchFilters = Omit<SearchQuery, 'tab' | 'q' | 'cursor' | 'limit'>;
