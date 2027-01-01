// Chat API thật (F09): REST để đọc / ghi, Socket.IO để nhận sự kiện (BR-F09-09).
import { io, type Socket } from 'socket.io-client';
import { z } from 'zod';
import { API_BASE_URL, refreshAuthSession, request } from '../../../services/http-client';
import {
  channelMembersSchema,
  channelReaderSchema,
  channelReadEventSchema,
  typingEventSchema,
  notificationSettingSchema,
  type ChannelMembers,
  type ChannelReader,
  type GroupKind,
  type MuteFor,
  type NotificationSetting,
  type NotifyLevel,
  chatRoomSchema,
  messagePageSchema,
  messageSchema,
  pinListSchema,
  roomSummarySchema,
  type ChatEvent,
  type ChatRoom,
  type ConnectionStatus,
  type Message,
  type MessagePage,
  type MessageQuery,
  type RoomSummary,
  type SendMessageInput,
} from '../model/chat-schemas';

function roomPath(kind: ChatRoom['kind'], roomId: string) {
  // /communities/:id là thông tin cộng đồng (feature communities); phần chat nằm ở /chat
  const id = encodeURIComponent(roomId);
  return kind === 'SPACE' ? `/spaces/${id}` : `/communities/${id}/chat`;
}

/** Các không gian nhóm (Space) mà người dùng đang tham gia (hiện ở thanh bên trái). */
export async function getMyRooms(signal?: AbortSignal): Promise<RoomSummary[]> {
  return z.array(roomSummarySchema).parse(await request('/me/spaces', { signal }));
}

export async function getRoom(kind: ChatRoom['kind'], roomId: string, signal?: AbortSignal): Promise<ChatRoom> {
  return chatRoomSchema.parse(await request(roomPath(kind, roomId), { signal }));
}

const channelPath = (channelId: string) => `/channels/${encodeURIComponent(channelId)}/messages`;

export async function getMessages(channelId: string, query: MessageQuery = {}, signal?: AbortSignal): Promise<MessagePage> {
  const params = new URLSearchParams();
  if (query.before) params.set('before', query.before);
  if (query.after) params.set('after', query.after);
  if (query.limit) params.set('limit', String(query.limit));
  const qs = params.toString();
  return messagePageSchema.parse(await request(`${channelPath(channelId)}${qs ? `?${qs}` : ''}`, { signal }));
}

export async function sendMessage(channelId: string, input: SendMessageInput): Promise<Message> {
  return messageSchema.parse(await request(channelPath(channelId), { method: 'POST', body: JSON.stringify(input) }));
}

export async function updateMessage(messageId: string, content: string): Promise<Message> {
  const data = await request(`/messages/${encodeURIComponent(messageId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ content }),
  });
  return messageSchema.parse(data);
}

export async function deleteMessage(messageId: string): Promise<void> {
  await request(`/messages/${encodeURIComponent(messageId)}`, { method: 'DELETE' });
}

/** GET /channels/:id/pins → tin đã ghim của kênh (tối đa 3), ghim trước đứng trước. */
export async function getPins(channelId: string, signal?: AbortSignal): Promise<Message[]> {
  const data = await request(`/channels/${encodeURIComponent(channelId)}/pins`, { signal });
  return pinListSchema.parse(data).items;
}

/** Owner / Moderator ghim (PUT) / bỏ ghim (DELETE). Quá 3 tin ghim → 409. */
export async function setMessagePinned(messageId: string, pinned: boolean): Promise<Message> {
  const data = await request(`/messages/${encodeURIComponent(messageId)}/pin`, { method: pinned ? 'PUT' : 'DELETE' });
  return messageSchema.parse(data);
}

export async function getChannelMembers(channelId: string, signal?: AbortSignal): Promise<ChannelMembers> {
  return channelMembersSchema.parse(await request(`/channels/${encodeURIComponent(channelId)}/members`, { signal }));
}

/** F13: mỗi thành viên đã đọc kênh Space tới tin nào. */
export async function getChannelReads(channelId: string, signal?: AbortSignal): Promise<ChannelReader[]> {
  return z.array(channelReaderSchema).parse(await request(`/channels/${encodeURIComponent(channelId)}/reads`, { signal }));
}

/** F13: báo mình đã đọc tới tin này. Mốc chỉ tăng, gửi tin cũ hơn thì BE giữ nguyên. */
export async function markChannelRead(channelId: string, messageId: string): Promise<void> {
  await request(`/channels/${encodeURIComponent(channelId)}/read`, { method: 'POST', body: JSON.stringify({ messageId }) });
}

export async function listNotificationSettings(signal?: AbortSignal): Promise<NotificationSetting[]> {
  return z.array(notificationSettingSchema).parse(await request('/me/notification-settings', { signal }));
}

export async function updateNotificationSetting(
  kind: GroupKind,
  groupId: string,
  input: { level?: NotifyLevel; muteFor?: MuteFor },
): Promise<NotificationSetting> {
  const data = await request(`/me/notification-settings/${kind.toLowerCase()}/${encodeURIComponent(groupId)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  return notificationSettingSchema.parse(data);
}

// ---- Realtime ----

interface Subscriber {
  onEvent: (event: ChatEvent) => void;
  onStatus: (status: ConnectionStatus) => void;
}

const subscribers = new Map<string, Set<Subscriber>>();
let socket: Socket | null = null;
let hasConnected = false;
/** Người dùng mà kết nối hiện tại thuộc về; socket xác thực bằng cookie lúc bắt tay. */
let socketUserId: string | null = null;
let windowHooked = false;
/** Sự kiện gửi riêng cho người dùng (F11...), gắn lại khi tạo socket mới. */
const userListeners = new Map<string, Set<(payload: unknown) => void>>();

const EVENT_TYPES = ['MESSAGE_CREATED', 'MESSAGE_UPDATED', 'MESSAGE_DELETED', 'CHANNEL_ACCESS_REVOKED', 'TYPING', 'CHANNEL_READ'] as const;

function channelOf(type: (typeof EVENT_TYPES)[number], payload: Record<string, unknown>): string | null {
  if (type === 'MESSAGE_CREATED' || type === 'MESSAGE_UPDATED') {
    return typeof (payload.message as { channelId?: unknown })?.channelId === 'string'
      ? (payload.message as { channelId: string }).channelId
      : null;
  }
  return typeof payload.channelId === 'string' ? payload.channelId : null;
}

function toEvent(type: (typeof EVENT_TYPES)[number], payload: Record<string, unknown>): ChatEvent | null {
  try {
    if (type === 'MESSAGE_CREATED' || type === 'MESSAGE_UPDATED') return { type, message: messageSchema.parse(payload.message) };
    if (type === 'TYPING') return { type, ...typingEventSchema.parse(payload) };
    if (type === 'CHANNEL_READ') return { type, ...channelReadEventSchema.parse(payload) };
    return { type, ...payload } as ChatEvent;
  } catch {
    return null; // bỏ qua sự kiện sai định dạng thay vì làm sập màn hình chat
  }
}

const broadcastStatus = (status: ConnectionStatus) =>
  subscribers.forEach((set) => set.forEach((sub) => sub.onStatus(status)));

function joinChannel(channelId: string) {
  socket?.emit('channel:join', { channelId });
}

function ensureSocket(): Socket {
  if (socket) return socket;
  socket = io(API_BASE_URL, { withCredentials: true });

  socket.on('connect', () => {
    // Kết nối lại: tham gia lại các kênh đang mở rồi báo để hook lấy tin bị lỡ (BR-F09-12).
    subscribers.forEach((_set, channelId) => joinChannel(channelId));
    broadcastStatus(hasConnected ? 'reconnected' : 'connected');
    hasConnected = true;
  });
  socket.on('disconnect', () => broadcastStatus('reconnecting'));
  socket.on('connect_error', async (error: Error & { data?: { code?: string } }) => {
    broadcastStatus('reconnecting');
    // AC-F09-17: token hết hạn → refresh rồi thử lại. Lỗi từ middleware thì client không tự thử lại.
    if (error.data?.code === 'AUTH_EXPIRED' && (await refreshAuthSession())) socket?.connect();
  });

  // Trình duyệt báo mất mạng ngay, không đợi socket hết hạn ping (~45 giây).
  // Có mạng lại thì kết nối lại ngay; 'connect' sẽ tham gia lại kênh và lấy tin bị lỡ.
  if (!windowHooked) {
    windowHooked = true;
    window.addEventListener('offline', () => broadcastStatus('reconnecting'));
    window.addEventListener('online', () => {
      socket?.disconnect();
      socket?.connect();
    });
  }

  userListeners.forEach((set, type) => set.forEach((handler) => socket?.on(type, handler)));

  for (const type of EVENT_TYPES) {
    socket.on(type, (payload: Record<string, unknown>) => {
      const channelId = channelOf(type, payload);
      const event = channelId ? toEvent(type, payload) : null;
      if (channelId && event) subscribers.get(channelId)?.forEach((sub) => sub.onEvent(event));
    });
  }
  return socket;
}

/** Nghe sự kiện realtime của một kênh. Trả về hàm hủy đăng ký. */
export function subscribe(
  channelId: string,
  onEvent: (event: ChatEvent) => void,
  onStatus: (status: ConnectionStatus) => void = () => {},
): () => void {
  const sub: Subscriber = { onEvent, onStatus };
  const set = subscribers.get(channelId) ?? new Set();
  const isFirst = set.size === 0;
  set.add(sub);
  subscribers.set(channelId, set);
  const s = ensureSocket();
  if (isFirst && s.connected) joinChannel(channelId);

  return () => {
    set.delete(sub);
    if (set.size === 0) {
      subscribers.delete(channelId);
      s.emit('channel:leave', { channelId });
    }
  };
}

/** F13: báo đang gõ / thôi gõ. Mất kết nối thì bỏ qua: tín hiệu cũ gửi lại sau không còn ý nghĩa. */
export function sendTyping(channelId: string, typing: boolean) {
  if (socket?.connected) socket.emit(typing ? 'typing:start' : 'typing:stop', { channelId });
}

/** Nghe một sự kiện gửi riêng cho người dùng đang đăng nhập (ví dụ NOTIFICATION_CREATED, hay 'connect'). Trả về hàm hủy. */
export function onUserEvent(type: string, handler: (payload: unknown) => void): () => void {
  const set = userListeners.get(type) ?? new Set();
  set.add(handler);
  userListeners.set(type, set);
  ensureSocket().on(type, handler);
  return () => {
    set.delete(handler);
    socket?.off(type, handler);
  };
}

/**
 * Báo người dùng hiện tại. Đổi người (đăng xuất, đăng nhập tài khoản khác trong cùng tab) thì đóng kết nối cũ:
 * socket mang danh tính lúc bắt tay, giữ lại sẽ nhận nhầm tin và thông báo của người trước.
 */
export function setRealtimeUser(userId: string | null) {
  if (userId === socketUserId) return;
  const previous = socketUserId;
  socketUserId = userId;
  // Lần đầu biết người dùng: socket (nếu có) vừa được tạo bằng chính phiên này, không cần nối lại.
  if (!socket || (previous === null && userId !== null)) return;
  socket.removeAllListeners();
  socket.disconnect();
  socket = null;
  hasConnected = false;
  // Người dùng mới vẫn đang mở kênh / chuông (component chưa gỡ): kết nối lại bằng phiên mới.
  if (userId && (subscribers.size > 0 || userListeners.size > 0)) ensureSocket();
}
