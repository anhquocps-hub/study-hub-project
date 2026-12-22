import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { verifyAccessToken } from '../utils/jwt.js';

/**
 * Socket.IO của F09 (spec mục 8.2). Socket chỉ để server đẩy sự kiện xuống;
 * gửi tin luôn qua REST (BR-F09-09).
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

const userRoom = (userId: string) => `user:${userId}`;
const channelRoom = (channelId: string) => `channel:${channelId}`;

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
      if (typeof payload?.channelId === 'string') await socket.leave(channelRoom(payload.channelId));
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

export type RevokeReason = 'KICKED' | 'BANNED' | 'LEFT' | 'CHANNEL_DELETED';

/** BR-F09-05: đẩy người dùng ra khỏi các kênh ngay khi mất quyền. */
export function revokeChannels(userId: string | null, channelIds: string[], reason: RevokeReason) {
  if (!io || channelIds.length === 0) return;
  const rooms = channelIds.map(channelRoom);
  if (userId) {
    io.in(userRoom(userId)).socketsLeave(rooms);
    for (const channelId of channelIds) io.to(userRoom(userId)).emit('CHANNEL_ACCESS_REVOKED', { channelId, reason });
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
