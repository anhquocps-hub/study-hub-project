import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../../services/http-client';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { mergeById } from '../../../shared/lib/pagination';
import { notificationsApi } from '../api';
import type { Notification } from '../model/notification-schemas';
import { subscribeRead } from './read-sync';

export const NOTIFICATION_PAGE_SIZE = 20;

/** Trang /notifications: danh sách phân trang, lọc chưa đọc, nhận thêm realtime. */
export function useNotificationList(unreadOnly: boolean) {
  const fetchPage = useCallback(
    (cursor: string | null, signal: AbortSignal) =>
      notificationsApi.listNotifications({ cursor, limit: NOTIFICATION_PAGE_SIZE, unread: unreadOnly }, signal),
    [unreadOnly],
  );
  const { state, retry } = useAsyncData(`notifications:${unreadOnly}`, (signal) => fetchPage(null, signal));
  const [items, setItems] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const loadMoreRef = useRef<AbortController | null>(null);

  useEffect(() => {
    // Đổi bộ lọc / thử lại: bỏ lượt tải thêm của danh sách cũ
    loadMoreRef.current?.abort();
    loadMoreRef.current = null;
    setIsLoadingMore(false);
    setLoadMoreError(null);
    if (state.status !== 'success') return;
    setItems(state.data.items);
    setNextCursor(state.data.nextCursor);
    setUnreadCount(state.data.unreadCount);
  }, [state]);

  useEffect(() => () => loadMoreRef.current?.abort(), []);

  const loadMore = useCallback(async () => {
    if (!nextCursor || loadMoreRef.current) return;
    const controller = new AbortController();
    loadMoreRef.current = controller;
    setIsLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await fetchPage(nextCursor, controller.signal);
      if (controller.signal.aborted) return;
      setItems((list) => mergeById(list, page.items));
      setNextCursor(page.nextCursor);
    } catch (error) {
      if (!controller.signal.aborted) setLoadMoreError(getErrorMessage(error));
    } finally {
      if (loadMoreRef.current === controller) {
        loadMoreRef.current = null;
        setIsLoadingMore(false);
      }
    }
  }, [nextCursor, fetchPage]);

  useEffect(() => {
    const refresh = new AbortController();
    /** Nối lại mạng: ghép trang đầu mới vào danh sách, không làm mất chỗ đang cuộn. */
    const catchUp = async () => {
      try {
        const page = await fetchPage(null, refresh.signal);
        if (refresh.signal.aborted) return;
        setItems((list) => mergeById(page.items, list));
        setUnreadCount(page.unreadCount);
      } catch {
        // Vẫn giữ danh sách đang có; lần nối lại sau sẽ thử tiếp
      }
    };
    const offNew = notificationsApi.subscribeNotifications(
      (notification, unread) => {
        setItems((list) => [notification, ...list.filter((n) => n.id !== notification.id)]);
        setUnreadCount(unread);
      },
      () => void catchUp(),
    );
    const offRead = subscribeRead({
      onRead: (ids) => {
        const isRead = (n: Notification) => !ids || ids.includes(n.id);
        setItems((list) => (unreadOnly ? list.filter((n) => !isRead(n)) : list.map((n) => (isRead(n) ? { ...n, read: true } : n))));
        // Đánh dấu tất cả khi đang lọc: các trang chưa tải cũng không còn gì chưa đọc
        if (!ids && unreadOnly) setNextCursor(null);
        if (!ids) setUnreadCount(0);
      },
      onSynced: setUnreadCount,
      onFailed: retry,
    });
    return () => {
      refresh.abort();
      offNew();
      offRead();
    };
  }, [fetchPage, retry, unreadOnly]);

  return { state, retry, items, unreadCount, hasMore: nextCursor !== null, isLoadingMore, loadMoreError, loadMore };
}
