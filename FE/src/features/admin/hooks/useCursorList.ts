import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, GENERIC_ERROR, getErrorMessage } from '../../../services/http-client';

interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

type ListState<T, P extends Page<T>> =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'success'; items: T[]; nextCursor: string | null; first: P };

/**
 * Danh sách phân trang cursor (constitution mục 3.6) có nút "Xem thêm".
 * Đổi `key` (bộ lọc) thì tải lại từ đầu và hủy request cũ. `replace` cập nhật một dòng sau thao tác.
 */
export function useCursorList<T extends { id: string }, P extends Page<T> = Page<T>>(
  key: string,
  load: (cursor: string | undefined, signal: AbortSignal) => Promise<P>,
) {
  const [state, setState] = useState<ListState<T, P>>({ status: 'loading' });
  const [reload, setReload] = useState(0);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading' });
    setMoreError(null);
    loadRef
      .current(undefined, controller.signal)
      .then((page) => {
        if (!controller.signal.aborted) setState({ status: 'success', items: page.items, nextCursor: page.nextCursor, first: page });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', message: error instanceof ApiError ? error.message : GENERIC_ERROR });
      });
    return () => controller.abort();
  }, [key, reload]);

  const retry = useCallback(() => setReload((n) => n + 1), []);

  const loadMore = async () => {
    if (state.status !== 'success' || !state.nextCursor) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = await loadRef.current(state.nextCursor, new AbortController().signal);
      setState((current) =>
        current.status === 'success' ? { ...current, items: [...current.items, ...page.items], nextCursor: page.nextCursor } : current,
      );
    } catch (error) {
      setMoreError(getErrorMessage(error));
    } finally {
      setLoadingMore(false);
    }
  };

  const replace = useCallback((item: T) => {
    setState((current) =>
      current.status === 'success' ? { ...current, items: current.items.map((x) => (x.id === item.id ? item : x)) } : current,
    );
  }, []);

  return { state, retry, loadMore, loadingMore, moreError, replace };
}
