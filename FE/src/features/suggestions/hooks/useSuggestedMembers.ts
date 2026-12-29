import { useAsyncData } from '../../../shared/hooks/use-async-data';
import type { Post } from '../../posts';
import { suggestionsApi } from '../api';

/** Tải lại khi chủ bài sửa yêu cầu tuyển hoặc vừa nhận / từ chối người, vì danh sách gợi ý đổi theo. */
export function useSuggestedMembers({ id, recruitment: r }: Post, limit: number) {
  const key = JSON.stringify([id, limit, r?.project?.techStack, r?.project?.levels, r?.studyGroup?.subjectId, r?.acceptedCount, r?.pendingRequestCount]);
  return useAsyncData(`suggested-members:${key}`, (signal) => suggestionsApi.suggestedMembers(id, limit, signal));
}
