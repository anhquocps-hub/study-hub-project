import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, GENERIC_ERROR } from '../../services/http-client';

export type AsyncState<T> =
  | { status: 'loading' }
  /** httpStatus: mã lỗi HTTP (ví dụ 404) để giao diện báo đúng loại lỗi; null nếu không phải lỗi từ BE. */
  /** error: ApiError gốc (đọc `code`/`details`), không có nếu không phải lỗi từ BE. */
  | { status: 'error'; message: string; httpStatus: number | null; error?: ApiError }
  | { status: 'success'; data: T };

/**
 * Tải dữ liệu bất đồng bộ và trả về đủ ba trạng thái loading / error / success.
 * - Đổi `key` thì tải lại; gọi `retry()` để thử lại sau khi lỗi.
 * - Rời trang hoặc đổi key giữa chừng thì hủy request cũ.
 * - `refresh()` tải lại ngầm: vẫn hiện dữ liệu cũ tới khi có dữ liệu mới, lỗi thì giữ nguyên (dùng khi có sự kiện realtime).
 */
export function useAsyncData<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [state, setState] = useState<AsyncState<T>>({ status: 'loading' });
  const [reloadCount, setReloadCount] = useState(0);
  const loadRef = useRef(load);
  const refreshRef = useRef<AbortController | null>(null);

  useEffect(() => {
    loadRef.current = load; // luôn dùng hàm load mới nhất mà không phải tải lại mỗi lần render
  });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    loadRef
      .current(controller.signal)
      // Đã đổi key (hoặc rời trang): kết quả về muộn của request cũ không được ghi đè kết quả mới.
      // Hàm load không tôn trọng signal (mock, hoặc fetch xong ngay trước khi hủy) vẫn có thể resolve.
      .then((data) => {
        if (!controller.signal.aborted) setState({ status: 'success', data });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState(
          error instanceof ApiError
            ? { status: 'error', message: error.message, httpStatus: error.status || null, error }
            : { status: 'error', message: GENERIC_ERROR, httpStatus: null },
        );
      });
    return () => {
      controller.abort();
      refreshRef.current?.abort();
    };
  }, [key, reloadCount]);

  const retry = useCallback(() => setReloadCount((count) => count + 1), []);
  const refresh = useCallback(() => {
    refreshRef.current?.abort();
    const controller = new AbortController();
    refreshRef.current = controller;
    loadRef
      .current(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ status: 'success', data });
      })
      .catch(() => undefined);
  }, []);
  return { state, retry, refresh };
}
