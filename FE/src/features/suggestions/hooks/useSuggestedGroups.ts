import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { suggestionsApi } from '../api';

export function useSuggestedGroups(limit: number) {
  return useAsyncData(`suggested-groups:${limit}`, (signal) => suggestionsApi.suggestedGroups(limit, signal));
}
