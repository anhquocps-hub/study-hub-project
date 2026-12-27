import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../../services/http-client';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { onRoomsChanged } from '../../../shared/lib/rooms-events';
import { chatApi } from '../api';
import { onUserEvent } from '../api/chat-api';
import type { Attachment, ChatEvent, ChatRoom, GroupRole, Message, SendMessageInput } from '../model/chat-schemas';

export function useMyRooms() {
  const result = useAsyncData('chat:my-rooms', (signal) => chatApi.getMyRooms(signal));
  const { retry } = result;
  useEffect(() => onRoomsChanged(retry), [retry]);
  return result;
}

export function useChatRoom(kind: ChatRoom['kind'], roomId: string) {
  return useAsyncData(`chat:room:${kind}:${roomId}`, (signal) => chatApi.getRoom(kind, roomId, signal));
}

/** Tin trên màn hình: tin đã lưu, hoặc tin mình vừa bấm gửi (gửi lạc quan). */
export interface ChatMessage extends Message {
  status: 'sent' | 'sending' | 'failed';
  /** Tin chưa lưu được: lý do và nội dung để gửi lại cùng clientId (BR-F09-10). */
  error?: string;
  input?: SendMessageInput;
}

export interface Viewer {
  id: string;
  fullName: string;
  avatarUrl: string | null;
  role: GroupRole | null;
}

const asSent = (message: Message): ChatMessage => ({ ...message, status: 'sent' });

/**
 * Thêm hoặc thay một tin đã lưu. Tin "đang gửi" cùng clientId bị thay (khớp tin lạc quan),
 * tin trùng id bị thay, không bao giờ hiện hai lần (BR-F09-12). Tin chưa lưu luôn nằm cuối.
 */
export function upsertMessage(list: ChatMessage[], message: Message): ChatMessage[] {
  const rest = message.clientId ? list.filter((m) => m.status === 'sent' || m.clientId !== message.clientId) : list;
  const index = rest.findIndex((m) => m.id === message.id);
  if (index >= 0) return rest.map((m, i) => (i === index ? asSent(message) : m));
  const sent = rest.filter((m) => m.status === 'sent');
  const pending = rest.filter((m) => m.status !== 'sent');
  let at = sent.length;
  while (at > 0 && sent[at - 1].createdAt > message.createdAt) at -= 1;
  return [...sent.slice(0, at), asSent(message), ...sent.slice(at), ...pending];
}

/** BR-F09-04: tin bị xóa giữ chỗ, các tin trả lời nó hiện "Tin nhắn đã bị xóa". */
export function markDeleted(list: ChatMessage[], messageId: string): ChatMessage[] {
  return list.map((m) => {
    if (m.id === messageId) return { ...m, content: '', attachments: [], isDeleted: true };
    if (m.replyTo?.id === messageId) return { ...m, replyTo: { ...m.replyTo, excerpt: '', isDeleted: true } };
    return m;
  });
}

/** Danh sách tin ghim theo thứ tự ghim; tin bỏ ghim hoặc đã xóa thì rời danh sách. */
function syncPin(list: Message[], message: Message): Message[] {
  const rest = list.filter((item) => item.id !== message.id);
  if (!message.pinnedAt || message.isDeleted) return rest;
  return [...rest, message].sort((a, b) => a.pinnedAt!.localeCompare(b.pinnedAt!));
}

function prependOlder(list: ChatMessage[], older: Message[]): ChatMessage[] {
  const known = new Set(list.map((m) => m.id));
  return [...older.filter((m) => !known.has(m.id)).map(asSent), ...list];
}

type LoadState = { status: 'loading' } | { status: 'error'; message: string; httpStatus: number | null } | { status: 'ready' };

/**
 * Tin nhắn của một kênh (F09): tải trang mới nhất, cuộn lên tải thêm, nghe sự kiện realtime,
 * gửi lạc quan + thử lại, sửa / xóa, lấy tin bị lỡ khi kết nối lại.
 */
export function useChannelMessages(channelId: string, viewer: Viewer | null) {
  const [items, setItems] = useState<ChatMessage[]>([]);
  /** Tin đã ghim của kênh (tối đa 3): có thể cũ hơn mọi tin đang tải nên lấy riêng. */
  const [pins, setPins] = useState<Message[]>([]);
  const [load, setLoad] = useState<LoadState>({ status: 'loading' });
  const [hasOlder, setHasOlder] = useState(false);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const [connection, setConnection] = useState<'connected' | 'reconnecting'>('connected');
  const [revoked, setRevoked] = useState<string | null>(null);
  const [reloadCount, setReloadCount] = useState(0);
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const viewerRef = useRef(viewer);
  viewerRef.current = viewer;

  const apply = useCallback((event: ChatEvent) => {
    if (event.type === 'MESSAGE_CREATED' || event.type === 'MESSAGE_UPDATED') {
      setItems((list) => upsertMessage(list, event.message));
      setPins((list) => (event.message.pinnedAt || list.some((item) => item.id === event.message.id) ? syncPin(list, event.message) : list));
    } else if (event.type === 'MESSAGE_DELETED') {
      setItems((list) => markDeleted(list, event.messageId));
      setPins((list) => list.filter((item) => item.id !== event.messageId));
    } else if (event.type === 'CHANNEL_ACCESS_REVOKED') {
      setRevoked(event.reason);
    }
  }, []);

  /** BR-F09-12: sau khi kết nối lại, lấy các tin mới hơn tin cuối đang có rồi gộp theo id. */
  const catchUp = useCallback(
    async (signal: AbortSignal) => {
      // Ghim / bỏ ghim lúc mất kết nối: lấy lại cả danh sách (tối đa 3 tin)
      void chatApi.getPins(channelId, signal).then(setPins, () => undefined);
      const last = [...itemsRef.current].reverse().find((m) => m.status === 'sent');
      if (!last) {
        // Kênh đang trống: không có mốc `after`, tải lại trang mới nhất.
        const page = await chatApi.getMessages(channelId, {}, signal);
        setItems((list) => page.items.reduce(upsertMessage, list));
        setHasOlder(page.hasMore);
        return;
      }
      let after = last.id;
      for (let page = 0; page < 20; page += 1) {
        const result = await chatApi.getMessages(channelId, { after, limit: 100 }, signal);
        setItems((list) => result.items.reduce(upsertMessage, list));
        if (!result.hasMore || result.items.length === 0) break;
        after = result.items[result.items.length - 1].id;
      }
    },
    [channelId],
  );

  useEffect(() => {
    const controller = new AbortController();
    setItems([]);
    setPins([]);
    setLoad({ status: 'loading' });
    // Lỗi tải tin ghim không chặn kênh: chỉ không hiện thanh tin ghim
    chatApi.getPins(channelId, controller.signal).then(
      (list) => setPins((live) => (live.length ? live : list)),
      () => undefined,
    );
    setHasOlder(false);
    setRevoked(null);
    chatApi
      .getMessages(channelId, {}, controller.signal)
      .then((page) => {
        // Sự kiện tới trong lúc đang tải trang đầu vẫn được giữ, gộp theo id.
        setItems((live) => page.items.reduce(upsertMessage, live));
        setHasOlder(page.hasMore);
        setLoad({ status: 'ready' });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const httpStatus = (error as { status?: number }).status ?? null;
        setLoad({ status: 'error', message: getErrorMessage(error), httpStatus });
      });

    const unsubscribe = chatApi.subscribe(channelId, apply, (status) => {
      setConnection(status === 'reconnecting' ? 'reconnecting' : 'connected');
      if (status === 'reconnected') void catchUp(controller.signal).catch(() => undefined);
    });
    // F15: quyền chủ đổi người thì nhãn vai trò cạnh tên trong các tin gần nhất cũng đổi.
    const offRole = onUserEvent('GROUP_ROLE_CHANGED', () => {
      chatApi.getMessages(channelId, {}, controller.signal).then(
        (page) => setItems((list) => page.items.reduce(upsertMessage, list)),
        () => undefined,
      );
    });
    return () => {
      controller.abort();
      unsubscribe();
      offRole();
    };
  }, [channelId, apply, catchUp, reloadCount]);

  const retryLoad = useCallback(() => setReloadCount((n) => n + 1), []);

  const loadOlder = useCallback(async () => {
    const first = itemsRef.current.find((m) => m.status === 'sent');
    if (!first || isLoadingOlder) return;
    setIsLoadingOlder(true);
    try {
      const page = await chatApi.getMessages(channelId, { before: first.id });
      setItems((list) => prependOlder(list, page.items));
      setHasOlder(page.hasMore);
    } finally {
      setIsLoadingOlder(false);
    }
  }, [channelId, isLoadingOlder]);

  const dispatch = useCallback(
    (input: SendMessageInput) => {
      chatApi
        .sendMessage(channelId, input)
        .then((message) => setItems((list) => upsertMessage(list, message)))
        .catch((error: unknown) =>
          setItems((list) =>
            list.map((m) =>
              m.status !== 'sent' && m.clientId === input.clientId ? { ...m, status: 'failed', error: getErrorMessage(error) } : m,
            ),
          ),
        );
    },
    [channelId],
  );

  /** Gửi lạc quan: tin hiện ngay với trạng thái "đang gửi". */
  const send = useCallback(
    (content: string, attachments: Attachment[], replyTo: ChatMessage | null, mentionIds: string[] = []) => {
      const me = viewerRef.current;
      if (!me) return;
      const clientId = crypto.randomUUID();
      const input: SendMessageInput = {
        clientId,
        content,
        replyToId: replyTo?.id ?? null,
        attachmentIds: attachments.map((a) => a.id),
        mentionIds,
      };
      const now = new Date().toISOString();
      const pending: ChatMessage = {
        id: `pending-${clientId}`,
        channelId,
        clientId,
        author: { id: me.id, fullName: me.fullName, avatarUrl: me.avatarUrl, universityName: null },
        authorRole: me.role,
        content,
        attachments,
        replyTo: replyTo && {
          id: replyTo.id,
          authorName: replyTo.author.fullName,
          excerpt: replyTo.isDeleted ? '' : replyTo.content.slice(0, 100),
          isDeleted: replyTo.isDeleted,
        },
        isEdited: false,
        isDeleted: false,
        pinnedAt: null,
        createdAt: now,
        updatedAt: now,
        status: 'sending',
        input,
      };
      setItems((list) => [...list, pending]);
      dispatch(input);
    },
    [channelId, dispatch],
  );

  /** "Gửi thất bại — Thử lại": gửi lại đúng clientId cũ. */
  const retrySend = useCallback(
    (clientId: string) => {
      const target = itemsRef.current.find((m) => m.status === 'failed' && m.clientId === clientId);
      if (!target?.input) return;
      setItems((list) => list.map((m) => (m === target ? { ...m, status: 'sending', error: undefined } : m)));
      dispatch(target.input);
    },
    [dispatch],
  );

  const discard = useCallback((clientId: string) => {
    setItems((list) => list.filter((m) => m.status === 'sent' || m.clientId !== clientId));
  }, []);

  const edit = useCallback(async (messageId: string, content: string) => {
    const message = await chatApi.updateMessage(messageId, content);
    setItems((list) => upsertMessage(list, message));
  }, []);

  const remove = useCallback(async (messageId: string) => {
    await chatApi.deleteMessage(messageId);
    setItems((list) => markDeleted(list, messageId));
    setPins((list) => list.filter((item) => item.id !== messageId));
  }, []);

  /** Owner / Moderator ghim / bỏ ghim. Ném lỗi (vd. 409 đã đủ 3 tin ghim) để nơi gọi báo. */
  const setPinned = useCallback(async (messageId: string, value: boolean) => {
    const message = await chatApi.setMessagePinned(messageId, value);
    setItems((list) => upsertMessage(list, message));
    setPins((list) => syncPin(list, message));
  }, []);

  return {
    items,
    load,
    retryLoad,
    hasOlder,
    isLoadingOlder,
    loadOlder,
    connection,
    revoked,
    send,
    retrySend,
    discard,
    edit,
    remove,
    pins,
    setPinned,
  };
}
