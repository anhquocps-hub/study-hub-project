import { useEffect, useState } from 'react';
import { ApiError, getErrorMessage } from '../../../services/http-client';
import { toast } from '../../../shared/ui';
import { commentsApi } from '../api';
import type { Comment } from '../model/comment-schemas';

/** Bình luận cần mở, lấy từ `#comment-<id>` trên địa chỉ. `key` đổi mỗi lần bấm, để bấm lại vẫn cuộn tới. */
export interface CommentFocusRequest {
  id: string;
  key: string;
}

/** Bình luận cần mở và bình luận gốc chứa nó (chính nó nếu là bình luận gốc). */
export interface CommentFocus {
  target: Comment;
  root: Comment;
}

type FocusState = { status: 'idle' } | { status: 'gone' } | { status: 'ready'; focus: CommentFocus };

/** Mở bình luận từ thông báo (F11b): tìm nó ở luồng nào, hoặc biết là đã bị xóa (BR-F11b-06). */
export function useFocusedComment(postId: string, request: CommentFocusRequest | undefined): FocusState {
  const [state, setState] = useState<FocusState>({ status: 'idle' });
  const id = request?.id;
  const key = request?.key;

  useEffect(() => {
    setState({ status: 'idle' });
    if (!id) return;
    const controller = new AbortController();
    const load = async (): Promise<FocusState> => {
      const target = await commentsApi.getComment(id, controller.signal);
      if (target.isDeleted || target.postId !== postId) return { status: 'gone' };
      const root = target.parentId ? await commentsApi.getComment(target.parentId, controller.signal) : target;
      return { status: 'ready', focus: { target, root } };
    };
    load()
      .then((next) => {
        if (!controller.signal.aborted) setState(next);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        if (error instanceof ApiError && error.status === 404) setState({ status: 'gone' });
        else toast.error(getErrorMessage(error)); // bài và bình luận vẫn đọc được, chỉ không cuộn tới được
      });
    return () => controller.abort();
  }, [postId, id, key]);

  return state;
}
