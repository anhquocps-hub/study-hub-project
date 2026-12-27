import { useCallback, useMemo, useState } from 'react';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { adminUsersApi } from '../api';
import type { UserListQuery } from '../model/admin-user-schemas';

/** Tải một trang người dùng theo bộ lọc; đổi bộ lọc thì tự tải lại và hủy request cũ. */
export function useUserList(query: UserListQuery) {
  const [reload, setReload] = useState(0);
  const queryKey = JSON.stringify(query);
  const key = `admin-users:${queryKey}:${reload}`;
  // A render can still see the previous success before useAsyncData starts the new request.
  const request = useMemo(() => ({ key }), [key]);
  const { state } = useAsyncData(key, async (signal) => ({
    request,
    page: await adminUsersApi.listUsers(query, signal),
  }));
  const retry = useCallback(() => setReload((count) => count + 1), []);

  if (state.status !== 'success') return { state, retry };
  if (state.data.request !== request) return { state: { status: 'loading' } as const, retry };
  return { state: { status: 'success', data: state.data.page } as const, retry };
}
