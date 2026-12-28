// Gọi API gợi ý thật của BE (F16).
import { request } from '../../../services/http-client';
import { suggestedGroupsSchema, type SuggestedGroupsResult } from '../model/suggestion-schemas';

/** GET /suggestions/groups?limit= */
export async function suggestedGroups(limit: number, signal?: AbortSignal): Promise<SuggestedGroupsResult> {
  return suggestedGroupsSchema.parse(await request(`/suggestions/groups?limit=${limit}`, { signal }));
}
