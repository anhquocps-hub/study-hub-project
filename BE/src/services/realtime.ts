import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Socket.IO của F09 (spec mục 8.2). Socket chỉ để server đẩy sự kiện xuống;
 * gửi tin luôn qua REST (BR-F09-09). Ngoại lệ: `typing:*` của F13, vì không ghi dữ liệu.
 * Phòng: `user:<id>` (mọi kết nối của một người), `channel:<id>` (đã channel:join).
 */
let io: Server | null = null;

type Ack = (result: { ok: true } | { ok: false; error: { message: string; code?: string } }) => void;
/** Kiểm tra quyền đọc kênh; gán từ message.service để tránh import vòng. */
type ReadCheck = (channelId: string, userId: string) => Promise<boolean>;
let canReadChannel: ReadCheck = async () => false;
export function setReadCheck(check: ReadCheck) {
  canReadChannel = check;
}
/** Người này có gửi tin được vào kênh không; có thì trả tên để hiện "An đang gõ…" (BR-F13-02). */
type TypingCheck = (channelId: string, userId: string) => Promise<{ fullName: string } | null>;
let typerOf: TypingCheck = async () => null;
export function setTypingCheck(check: TypingCheck) {
  typerOf = check;
}

function tokenFrom(socket: Socket): string | null {
  const fromAuth = socket.handshake.auth?.token;
  if (typeof fromAuth === 'string' && fromAuth) return fromAuth;
  const cookie = socket.handshake.headers.cookie ?? '';
  for (const part of cookie.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === 'accessToken') return decodeURIComponent(rest.join('='));
  }
  return null;
}

/**
 * Trạng thái trực tuyến: đếm số kết nối socket của mỗi người (giữ trong bộ nhớ, một tiến trình BE).
 * Kết nối đầu tiên → online. Ngắt kết nối cuối → chờ PRESENCE_GRACE_MS rồi mới offline, để F5 / mạng chập
 * chờn không làm trạng thái nhấp nháy.
 */
const PRESENCE_GRACE_MS = Number(process.env.PRESENCE_GRACE_MS ?? 15_000);
const connections = new Map<string, number>();
const offlineTimers = new Map<string, ReturnType<typeof setTimeout>>();
type PresenceListener = (userId: string, online: boolean) => void;
let onPresence: PresenceListener = () => undefined;
/** Gán từ presence.service để tránh import vòng. */
export function setPresenceListener(listener: PresenceListener) {
  onPresence = listener;
}

export function isOnline(userId: string) {
  return connections.has(userId);
}

// connections: userId → số kết nối đang mở. Đang trong thời gian chờ thì vẫn có mục với giá trị 0 (còn online).
function connected(userId: string) {
  const pending = offlineTimers.get(userId);
  if (pending) {
    clearTimeout(pending);
    offlineTimers.delete(userId);
  }
  const wasOnline = connections.has(userId);
  connections.set(userId, (connections.get(userId) ?? 0) + 1);
  if (!wasOnline) onPresence(userId, true);
}

function disconnected(userId: string) {
  const count = Math.max(0, (connections.get(userId) ?? 1) - 1);
  connections.set(userId, count);
  if (count > 0 || offlineTimers.has(userId)) return;
  offlineTimers.set(
    userId,
    setTimeout(() => {
      offlineTimers.delete(userId);
      if ((connections.get(userId) ?? 0) > 0) return;
      connections.delete(userId);
      onPresence(userId, false);
    }, PRESENCE_GRACE_MS),
  );
}

const userRoom = (userId: string) => `user:${userId}`;
const channelRoom = (channelId: string) => `channel:${channelId}`;

const TYPING_MIN_GAP_MS = 500;

/**
 * Đang gõ (F13) của một kết nối, chỉ giữ trong bộ nhớ. Rời kênh hoặc ngắt kết nối thì tự báo ngừng gõ,
 * nên đóng tab là dòng "đang gõ" mất ngay.
 */
function trackTyping(socket: Socket, userId: string) {
  const active = new Map<string, { fullName: string; at: number }>();
  // Kiểm quyền bất đồng bộ: `stop` tới trong lúc đó làm đổi số này, `start` cũ bị bỏ qua.
  let stops = 0;
  const emit = (channelId: string, fullName: string, typing: boolean) =>
    io?.to(channelRoom(channelId)).except(userRoom(userId)).emit('TYPING', { channelId, userId, fullName, typing });

  const stop = (channelId: string) => {
    stops += 1;
    const entry = active.get(channelId);
    if (!entry) return;
    active.delete(channelId);
    emit(channelId, entry.fullName, false);
  };

  /** false = chưa vào kênh hoặc không có quyền gửi tin. */
  const start = async (channelId: string) => {
    const inRoom = () => socket.rooms.has(channelRoom(channelId));
    if (!inRoom()) return false;
    if (Date.now() - (active.get(channelId)?.at ?? 0) < TYPING_MIN_GAP_MS) return true;
    const before = stops;
    const typer = await typerOf(channelId, userId).catch(() => null);
    if (!typer) return false;
    if (stops !== before || !inRoom()) return true;
    active.set(channelId, { fullName: typer.fullName, at: Date.now() });
    emit(channelId, typer.fullName, true);
    return true;
  };

  return { start, stop, stopAll: () => [...active.keys()].forEach(stop) };
}

export function initRealtime(server: HttpServer) {
  io = new Server(server, {
    cors: { origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173', credentials: true },
  });

  io.use((socket, next) => {
    const token = tokenFrom(socket);
    try {
      if (!token) throw new Error('missing');
      socket.data.userId = verifyAccessToken(token).userId;
      next();
    } catch {
      // AC-F09-17: FE thấy mã này thì refresh token rồi kết nối lại.
      const error = new Error('Phiên đăng nhập đã hết hạn.') as Error & { data?: unknown };
      error.data = { code: 'AUTH_EXPIRED' };
      next(error);
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    void socket.join(userRoom(userId));
    connected(userId);
    const typing = trackTyping(socket, userId);
    socket.on('disconnect', () => {
      typing.stopAll();
      disconnected(userId);
    });

    socket.on('channel:join', async (payload: { channelId?: unknown }, ack?: Ack) => {
      const channelId = typeof payload?.channelId === 'string' ? payload.channelId : '';
      const allowed = channelId ? await canReadChannel(channelId, userId).catch(() => false) : false;
      if (!allowed) {
        ack?.({ ok: false, error: { message: 'Không tìm thấy kênh.', code: 'NOT_FOUND' } });
        return;
      }
      await socket.join(channelRoom(channelId));
      ack?.({ ok: true });
    });

    socket.on('channel:leave', async (payload: { channelId?: unknown }, ack?: Ack) => {
      if (typeof payload?.channelId === 'string') {
        typing.stop(payload.channelId);
        await socket.leave(channelRoom(payload.channelId));
      }
      ack?.({ ok: true });
    });

    socket.on('typing:start', async (payload: { channelId?: unknown }, ack?: Ack) => {
      const allowed = typeof payload?.channelId === 'string' && (await typing.start(payload.channelId));
      ack?.(allowed ? { ok: true } : { ok: false, error: { message: 'Không tìm thấy kênh.', code: 'NOT_FOUND' } });
    });

    socket.on('typing:stop', (payload: { channelId?: unknown }, ack?: Ack) => {
      if (typeof payload?.channelId === 'string') typing.stop(payload.channelId);
      ack?.({ ok: true });
    });
  });
  return io;
}

/**
 * Phát sự kiện tin nhắn. Người gửi nhận bản có `clientId` qua phòng của mình
 * (để FE khớp với tin "đang gửi"); người khác nhận bản `clientId = null`.
 */
export function emitMessageEvent(
  type: 'MESSAGE_CREATED' | 'MESSAGE_UPDATED',
  channelId: string,
  authorId: string,
  forAuthor: object,
  forOthers: object,
) {
  if (!io) return;
  io.to(channelRoom(channelId)).except(userRoom(authorId)).emit(type, { message: forOthers });
  io.to(userRoom(authorId)).emit(type, { message: forAuthor });
}

export function emitToChannel(channelId: string, type: string, payload: object) {
  io?.to(channelRoom(channelId)).emit(type, payload);
}

/** Người đọc hiện trong danh sách đã xem (F13). */
export interface Reader {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}

/** Mốc đọc của một người trong kênh vừa đổi (F13). */
export function emitChannelRead(channelId: string, user: Reader, messageId: string) {
  emitToChannel(channelId, 'CHANNEL_READ', { channelId, user, messageId });
}

/** Một sự kiện tới nhiều kênh: mỗi socket chỉ nhận một lần dù đang ở nhiều kênh trong danh sách. */
export function emitToChannels(channelIds: string[], type: string, payload: object) {
  if (!io || channelIds.length === 0) return;
  io.to(channelIds.map(channelRoom)).emit(type, payload);
}

export type RevokeReason = 'KICKED' | 'BANNED' | 'LEFT' | 'CHANNEL_DELETED';

/** BR-F09-05: đẩy người dùng ra khỏi các kênh ngay khi mất quyền. */
export function revokeChannels(userId: string | null, channelIds: string[], reason: RevokeReason) {
  if (!io || channelIds.length === 0) return;
  const rooms = channelIds.map(channelRoom);
  if (userId) {
    io.in(userRoom(userId)).socketsLeave(rooms);
    for (const channelId of channelIds) {
      io.to(userRoom(userId)).emit('CHANNEL_ACCESS_REVOKED', { channelId, reason });
      // BR-F13-07: người ở lại gỡ người này khỏi danh sách đã xem.
      emitToChannel(channelId, 'CHANNEL_READ', { channelId, user: { id: userId }, messageId: null });
    }
  } else {
    // Kênh bị xóa: báo cho mọi người đang mở rồi đóng phòng.
    for (const channelId of channelIds) io.to(channelRoom(channelId)).emit('CHANNEL_ACCESS_REVOKED', { channelId, reason });
    io.in(rooms).socketsLeave(rooms);
  }
}

/** Gửi một sự kiện tới mọi tab đang mở của một người dùng (F11). */
export function emitToUser(userId: string, type: string, payload: object) {
  io?.to(userRoom(userId)).emit(type, payload);
}
