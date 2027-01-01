import { z } from 'zod';
import { groupSchema, personSchema } from '../../search';

/** Vì sao được gợi ý (BR-F16-06). */
export const matchReasonSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('SKILLS'), matched: z.array(z.string()), total: z.number() }),
  z.object({ type: z.literal('LEVEL') }),
  z.object({ type: z.literal('SUBJECT'), name: z.string() }),
  z.object({ type: z.literal('UNIVERSITY'), name: z.string() }),
]);
export type MatchReason = z.infer<typeof matchReasonSchema>;

export const matchFitSchema = z.enum(['HIGH', 'MEDIUM']);
export type MatchFit = z.infer<typeof matchFitSchema>;
export const FIT_LABELS: Record<MatchFit, string> = { HIGH: 'Rất phù hợp', MEDIUM: 'Phù hợp' };

export const missingInfoSchema = z.enum(['SKILLS', 'SUBJECTS']);
export type MissingInfo = z.infer<typeof missingInfoSchema>;

export const suggestedGroupSchema = z.object({
  group: groupSchema,
  /** 0–100, chỉ để sắp xếp; không hiện trên giao diện. */
  score: z.number(),
  fit: matchFitSchema,
  reasons: z.array(matchReasonSchema),
});
export type SuggestedGroup = z.infer<typeof suggestedGroupSchema>;

export const suggestedGroupsSchema = z.object({
  items: z.array(suggestedGroupSchema),
  /** Phần hồ sơ còn trống nên chưa gợi ý được. */
  missing: z.array(missingInfoSchema),
});
export type SuggestedGroupsResult = z.infer<typeof suggestedGroupsSchema>;

export const suggestedMemberSchema = z.object({
  person: personSchema,
  score: z.number(),
  fit: matchFitSchema,
  reasons: z.array(matchReasonSchema),
  /** Có bài "Tìm project" mà chủ bài xem được. */
  seekingProject: z.boolean(),
});
export type SuggestedMember = z.infer<typeof suggestedMemberSchema>;

export const suggestedMembersSchema = z.object({ items: z.array(suggestedMemberSchema) });
export type SuggestedMembersResult = z.infer<typeof suggestedMembersSchema>;

/** `about`: gợi ý đang nói về nhóm (cho tôi) hay về người (cho nhóm tôi). */
export function reasonText(reason: MatchReason, about: 'group' | 'person' = 'group'): string {
  switch (reason.type) {
    case 'SKILLS':
      return `Khớp ${reason.matched.length}/${reason.total} kỹ năng: ${reason.matched.join(', ')}`;
    case 'LEVEL':
      return 'Trình độ phù hợp';
    case 'SUBJECT':
      return about === 'person' ? `Đang học ${reason.name}` : `Cùng môn ${reason.name}`;
    case 'UNIVERSITY':
      return `Cùng trường ${reason.name}`;
  }
}
