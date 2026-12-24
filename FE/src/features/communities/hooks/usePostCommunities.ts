import { useCallback, useMemo } from 'react';
import { communitiesApi } from '../api';
import { useMyCommunities } from './useCommunities';

/**
 * Dữ liệu cho ô "Đăng ở" của khung đăng bài: các cộng đồng đã tham gia và hàm tìm thành viên một cộng đồng
 * (gợi ý @ chỉ trong cộng đồng đó, vì bài cộng đồng chỉ thành viên xem được).
 */
export function usePostCommunities() {
  const { state } = useMyCommunities();
  const communities = useMemo(
    () =>
      state.status === 'success'
        ? state.data.filter((c) => c.membership === 'MEMBER').map((c) => ({ id: c.id, name: c.name }))
        : [],
    [state],
  );
  const searchMembers = useCallback(
    async (communityId: string, query: string, signal: AbortSignal) =>
      (await communitiesApi.searchMembers(communityId, query, signal)).map((m) => ({ ...m, universityName: null })),
    [],
  );
  return { communities, searchMembers };
}
