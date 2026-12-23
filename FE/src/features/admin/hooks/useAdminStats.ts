import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { adminApi } from '../api';
import { useAdminVersion } from './admin-refresh';

/** GET /admin/stats, tự tải lại sau mỗi thao tác quản trị. */
export function useAdminStats() {
  const version = useAdminVersion();
  return useAsyncData(`admin:stats:${version}`, (signal) => adminApi.getStats(signal));
}
