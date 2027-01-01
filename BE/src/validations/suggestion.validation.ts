import { z } from 'zod';

const LIMIT_MESSAGE = 'Số gợi ý phải là số nguyên từ 1 đến 20.';

/** GET /suggestions/groups và GET /posts/{postId}/suggested-members (F16). */
export const suggestionQuery = z.object({
  limit: z.coerce.number(LIMIT_MESSAGE).int(LIMIT_MESSAGE).min(1, LIMIT_MESSAGE).max(20, LIMIT_MESSAGE).default(6),
});

export type SuggestionQuery = z.output<typeof suggestionQuery>;
