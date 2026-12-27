import { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import { spaceNameFor } from '../policies/recruitment.policy.js';
import { afterCursor, decodeCursor, NEWEST_FIRST, parseLimit, toPage } from '../utils/cursor.js';
import type { DomainEvent } from './events.js';
import { emitToUser } from './realtime.js';

/** F11 (bản tối thiểu): thông báo từ sự kiện F07 — xin vào nhóm, được nhận / từ chối, lời mời. */

const include = {
  actor: { select: { id: true, fullName: true, profile: { select: { avatarUrl: true } } } },
} satisfies Prisma.NotificationInclude;

type Row = Prisma.NotificationGetPayload<{ include: typeof include }>;

interface NotificationData {
  postId?: string;
  spaceId?: string | null;
  groupName?: string;
  /** Thông báo của cộng đồng (xin vào / được duyệt): mở thẳng tab Thành viên hoặc trang cộng đồng. */
  communityId?: string;
}

/** Đúng schema `Notification` trong openapi.yaml. */
function toView(row: Row) {
  const data = (row.data ?? {}) as NotificationData;
  return {
    id: row.id,
    type: row.type,
    actor: row.actor && { id: row.actor.id, fullName: row.actor.fullName, avatarUrl: row.actor.profile?.avatarUrl ?? null },
    postId: data.postId ?? null,
    spaceId: data.spaceId ?? null,
    groupName: data.groupName ?? '',
    communityId: data.communityId ?? null,
    read: row.readAt !== null,
    createdAt: row.createdAt.toISOString(),
  };
}

const unreadCountOf = (userId: string) => prisma.notification.count({ where: { userId, readAt: null } });

/** Lưu thông báo rồi đẩy tới người nhận qua socket (`NOTIFICATION_CREATED`). Tự báo cho chính mình thì bỏ qua. */
export async function notify(event: DomainEvent) {
  if (event.to === event.actorId) return;
  const recruitment = await prisma.recruitment.findUnique({
    where: { id: event.recruitmentId },
    select: {
      postId: true,
      project: { select: { projectName: true } },
      studyGroup: { select: { classCode: true, subject: { select: { name: true } } } },
    },
  });
  if (!recruitment) return;
  const sg = recruitment.studyGroup;
  const data: NotificationData = {
    postId: recruitment.postId,
    spaceId: event.spaceId ?? null,
    groupName: spaceNameFor({ project: recruitment.project, studyGroup: sg && { subjectName: sg.subject.name, classCode: sg.classCode } }),
  };
  const row = await prisma.notification.create({
    data: { userId: event.to, type: event.type, actorId: event.actorId, data: data as Prisma.InputJsonObject },
    include,
  });
  emitToUser(event.to, 'NOTIFICATION_CREATED', { notification: toView(row), unreadCount: await unreadCountOf(event.to) });
}

export type UserNotificationType =
  | 'FRIEND_REQUEST_CREATED'
  | 'FRIEND_REQUEST_ACCEPTED'
  | 'SPACE_INVITE_CREATED'
  | 'SPACE_INVITE_ACCEPTED'
  | 'COMMUNITY_JOIN_REQUESTED'
  | 'COMMUNITY_JOIN_APPROVED'
  | 'OWNERSHIP_TRANSFERRED';

/**
 * Thông báo không gắn với bài tuyển (kết bạn, lời mời vào Space, xin vào cộng đồng, chuyển quyền chủ). Space gửi kèm
 * `{ spaceId, groupName }`, cộng đồng gửi kèm `{ communityId, groupName }`.
 * Chạy nền: lỗi chỉ ghi log, không làm hỏng thao tác chính.
 */
export function notifyUser(to: string, type: UserNotificationType, actorId: string, data: NotificationData = {}) {
  if (to === actorId) return;
  void (async () => {
    const row = await prisma.notification.create({
      data: { userId: to, type, actorId, data: data as Prisma.InputJsonObject },
      include,
    });
    emitToUser(to, 'NOTIFICATION_CREATED', { notification: toView(row), unreadCount: await unreadCountOf(to) });
  })().catch((error: unknown) => console.error('[notification] không lưu được thông báo', type, error));
}

export class NotificationService {
  static async list(userId: string, query: { cursor?: string; limit?: string }) {
    const limit = parseLimit(query.limit);
    const [rows, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { AND: [{ userId }, afterCursor(decodeCursor(query.cursor))] },
        include,
        orderBy: NEWEST_FIRST,
        take: limit + 1,
      }),
      unreadCountOf(userId),
    ]);
    const page = toPage(rows, limit);
    return { items: page.items.map(toView), nextCursor: page.nextCursor, unreadCount };
  }

  /** Đánh dấu đã đọc: các id gửi lên (chỉ của chính mình), hoặc tất cả nếu không gửi id. */
  static async markRead(userId: string, ids: string[] | undefined) {
    await prisma.notification.updateMany({
      where: { userId, readAt: null, ...(ids && { id: { in: ids } }) },
      data: { readAt: new Date() },
    });
    return { unreadCount: await unreadCountOf(userId) };
  }
}
