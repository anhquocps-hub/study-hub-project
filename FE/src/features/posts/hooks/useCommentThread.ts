import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../../services/http-client';
import { mergeById } from '../../../shared/lib/pagination';
import { commentsApi } from '../api';
import type { Comment } from '../model/comment-schemas';

export const COMMENT_PAGE_SIZE = 5;
/** Tìm một bình luận cũ thì tải trang lớn (mức tối đa của BE) để ít lần gọi. */
const SEEK_PAGE_SIZE = 50;

/**
 * Đưa bình luận về đúng chỗ trong danh sách mới nhất trước. Nếu nó cũ hơn mọi bình luận đã tải
 * mà còn trang chưa tải thì bỏ qua: nó sẽ đến đúng chỗ khi tải thêm.
 */
function insertNewestFirst(list: Comment[], comment: Comment, hasMore: boolean): Comment[] {
  const index = list.findIndex((item) => item.createdAt < comment.createdAt);
  if (index === -1) return hasMore ? list : [...list, comment];
  return [...list.slice(0, index), comment, ...list.slice(index)];
}

type ThreadStatus = 'idle' | 'loading' | 'error' | 'success';

/**
 * Một luồng bình luận: bình luận gốc của bài (parentId = null) hoặc phản hồi của một bình luận gốc.
 * - Chỉ tải khi `enabled` (ví dụ người dùng bấm mở bình luận / "Xem phản hồi").
 * - create/update/remove ném lỗi để form hiển thị; remove trả về số bình luận bớt đi (luôn 1)
 *   để nơi gọi cập nhật commentCount của bài.
 * - Xóa bình luận gốc còn phản hồi: giữ chỗ "Bình luận đã bị xóa" (BR-F04-13).
 * - Kết quả của request cũ (đổi bài, thử lại, rời trang) bị bỏ qua để không ghi đè dữ liệu mới.
 * - Luồng bình luận gốc có thêm `pinned`: bình luận tác giả bài đã ghim (tối đa 3), hiện trên cùng
 *   và không lặp lại trong `comments`.
 */
export function useCommentThread(postId: string, parentId: string | null, enabled: boolean) {
  const [status, setStatus] = useState<ThreadStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [pinned, setPinnedList] = useState<Comment[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  /** Tín hiệu hủy của "phiên" tải hiện tại; mọi request sau đó kiểm tra để bỏ kết quả cũ. */
  const sessionRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const session = new AbortController();
    sessionRef.current = session;
    setStatus('loading');
    setError(null);
    setComments([]);
    setPinnedList([]);
    setNextCursor(null);
    setIsLoadingMore(false);
    setLoadMoreError(null);
    commentsApi
      .listComments(postId, { ...(parentId ? { parentId } : {}), limit: COMMENT_PAGE_SIZE }, session.signal)
      .then((page) => {
        if (session.signal.aborted) return;
        setComments(page.items);
        setPinnedList(page.pinned ?? []);
        setNextCursor(page.nextCursor);
        setStatus('success');
      })
      .catch((err: unknown) => {
        if (session.signal.aborted) return;
        setError(getErrorMessage(err));
        setStatus('error');
      });
    return () => {
      session.abort();
      if (sessionRef.current === session) sessionRef.current = null;
    };
  }, [postId, parentId, enabled, reloadCount]);

  const retry = useCallback(() => setReloadCount((count) => count + 1), []);

  const loadMore = async () => {
    const signal = sessionRef.current?.signal;
    if (!nextCursor || isLoadingMore || !signal) return;
    setIsLoadingMore(true);
    setLoadMoreError(null);
    try {
      const query = { ...(parentId ? { parentId } : {}), cursor: nextCursor, limit: COMMENT_PAGE_SIZE };
      const page = await commentsApi.listComments(postId, query, signal);
      if (signal.aborted) return;
      setComments((list) => mergeById(list, page.items));
      setNextCursor(page.nextCursor);
    } catch (err) {
      if (!signal.aborted) setLoadMoreError(getErrorMessage(err));
    } finally {
      if (!signal.aborted) setIsLoadingMore(false);
    }
  };

  /**
   * Bảo đảm một bình luận của luồng này có trong danh sách (mở từ thông báo). Bình luận viết sau khi luồng
   * đã tải thì chèn vào; bình luận ở trang chưa tải thì tải tiếp cho tới khi gặp, để thứ tự không bị sai.
   */
  const reveal = async (comment: Comment) => {
    const signal = sessionRef.current?.signal;
    if (!signal) return;
    const isIt = (item: Comment) => item.id === comment.id;
    if (comment.pinnedAt !== null) {
      setPinnedList((list) => (list.some(isIt) ? list.map((item) => (isIt(item) ? comment : item)) : [...list, comment]));
      return;
    }
    let found = comments;
    let cursor = nextCursor;
    const oldest = comments.at(-1);
    const isNewRoot = parentId === null && oldest !== undefined && comment.createdAt > oldest.createdAt;
    if (cursor && !isNewRoot && !found.some(isIt)) {
      setIsLoadingMore(true);
      setLoadMoreError(null);
      try {
        while (cursor && !found.some(isIt)) {
          const query = { ...(parentId ? { parentId } : {}), cursor, limit: SEEK_PAGE_SIZE };
          const page = await commentsApi.listComments(postId, query, signal);
          if (signal.aborted) return;
          found = mergeById(found, page.items);
          cursor = page.nextCursor;
        }
      } catch (err) {
        if (!signal.aborted) setLoadMoreError(getErrorMessage(err));
        return;
      } finally {
        if (!signal.aborted) setIsLoadingMore(false);
      }
      setNextCursor(cursor);
    }
    setComments((current) => {
      const list = mergeById(current, found);
      if (list.some(isIt)) return list.map((item) => (isIt(item) ? comment : item));
      return parentId ? [...list, comment] : insertNewestFirst(list, comment, cursor !== null);
    });
  };

  const create = async (content: string) => {
    const signal = sessionRef.current?.signal;
    const comment = await commentsApi.createComment(postId, { content, parentId });
    if (!signal?.aborted) {
      setComments((list) => {
        if (!parentId) return [comment, ...list]; // bình luận gốc mới hiện trên cùng
        // Phản hồi xếp cũ → mới: nếu còn trang chưa tải, phản hồi mới sẽ đến đúng chỗ ở trang cuối.
        return nextCursor ? list : [...list, comment];
      });
    }
    return comment;
  };

  const update = async (commentId: string, content: string) => {
    const signal = sessionRef.current?.signal;
    const updated = await commentsApi.updateComment(commentId, { content });
    if (signal?.aborted) return;
    const replace = (list: Comment[]) => list.map((comment) => (comment.id === updated.id ? updated : comment));
    setComments(replace);
    setPinnedList(replace);
  };

  const remove = async (commentId: string): Promise<number> => {
    const signal = sessionRef.current?.signal;
    const pinnedTarget = pinned.find((comment) => comment.id === commentId);
    const target = pinnedTarget ?? comments.find((comment) => comment.id === commentId);
    await commentsApi.deleteComment(commentId);
    const keepPlaceholder = target !== undefined && target.parentId === null && target.replyCount > 0;
    if (signal?.aborted) return 1;
    if (pinnedTarget) {
      // Xóa bình luận đang ghim: BE bỏ ghim; còn phản hồi thì chỗ giữ "đã xóa" về danh sách thường
      setPinnedList((list) => list.filter((comment) => comment.id !== commentId));
      if (keepPlaceholder) {
        const placeholder = { ...pinnedTarget, isDeleted: true, content: '', pinnedAt: null };
        setComments((list) => insertNewestFirst(list, placeholder, nextCursor !== null));
      }
    } else {
      setComments((list) =>
        keepPlaceholder
          ? list.map((comment) => (comment.id === commentId ? { ...comment, isDeleted: true, content: '' } : comment))
          : list.filter((comment) => comment.id !== commentId),
      );
    }
    return 1;
  };

  /** Tác giả bài ghim / bỏ ghim một bình luận gốc. Ném lỗi (vd. 409 đã đủ 3 ghim) để nơi gọi báo. */
  const setPinned = async (commentId: string, value: boolean) => {
    const signal = sessionRef.current?.signal;
    const updated = await commentsApi.setCommentPinned(commentId, value);
    if (signal?.aborted) return;
    if (value) {
      setComments((list) => list.filter((comment) => comment.id !== commentId));
      setPinnedList((list) => [...list.filter((comment) => comment.id !== commentId), updated]);
    } else {
      setPinnedList((list) => list.filter((comment) => comment.id !== commentId));
      setComments((list) => insertNewestFirst(list.filter((comment) => comment.id !== commentId), updated, nextCursor !== null));
    }
  };

  /** Phản hồi được thêm/xóa trong luồng con: cập nhật số phản hồi của bình luận gốc. */
  const adjustReplyCount = useCallback((commentId: string, delta: number) => {
    // Bình luận đang ghim không bao giờ ở trạng thái đã xóa: chỉ cần cập nhật số
    setPinnedList((list) =>
      list.map((comment) => (comment.id === commentId ? { ...comment, replyCount: Math.max(0, comment.replyCount + delta) } : comment)),
    );
    setComments((list) =>
      list.flatMap((comment) => {
        if (comment.id !== commentId) return [comment];
        const replyCount = Math.max(0, comment.replyCount + delta);
        // Gốc đã xóa mà hết phản hồi thì ẩn hẳn, giống BE.
        return comment.isDeleted && replyCount === 0 ? [] : [{ ...comment, replyCount }];
      }),
    );
  }, []);

  return {
    status,
    error,
    retry,
    comments,
    pinned,
    hasMore: nextCursor !== null,
    isLoadingMore,
    loadMoreError,
    loadMore,
    reveal,
    create,
    update,
    remove,
    setPinned,
    adjustReplyCount,
  };
}
