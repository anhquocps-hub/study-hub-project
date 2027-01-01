// Gọi API gợi ý thật của BE (F16).
import { request } from '../../../services/http-client';
import { suggestedGroupsSchema, suggestedMembersSchema, type SuggestedGroupsResult, type SuggestedMembersResult } from '../model/suggestion-schemas';

/** GET /suggestions/groups?limit= */
export async function suggestedGroups(limit: number, signal?: AbortSignal): Promise<SuggestedGroupsResult> {
  return suggestedGroupsSchema.parse(await request(`/suggestions/groups?limit=${limit}`, { signal }));
}

/** GET /posts/{postId}/suggested-members?limit= (chỉ chủ bài) */
export async function suggestedMembers(postId: string, limit: number, signal?: AbortSignal): Promise<SuggestedMembersResult> {
  return suggestedMembersSchema.parse(await request(`/posts/${encodeURIComponent(postId)}/suggested-members?limit=${limit}`, { signal }));
}
