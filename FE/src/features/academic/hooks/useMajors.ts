import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { academicApi } from '../api';

/**
 * Danh sách ngành của một trường; chưa chọn trường thì trả danh sách rỗng, không gọi API.
 * `includeArchived`: kèm ngành cũ còn người dùng, cho bộ lọc và form sửa.
 */
export function useMajors(universityId: string, includeArchived = false) {
  return useAsyncData(`majors:${universityId}:${includeArchived}`, (signal) =>
    universityId === '' ? Promise.resolve([]) : academicApi.getMajors(universityId, signal, includeArchived),
  );
}
