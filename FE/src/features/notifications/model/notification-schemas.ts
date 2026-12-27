import { z } from 'zod';

/** Đúng schema `Notification` trong specs/api/openapi.yaml (F11 bản tối thiểu). */
export const notificationTypeSchema = z.enum([
  'JOIN_REQUEST_CREATED',
  'JOIN_REQUEST_ACCEPTED',
  'JOIN_REQUEST_REJECTED',
  'INVITATION_CREATED',
  'INVITATION_ACCEPTED',
  'FRIEND_REQUEST_CREATED',
  'FRIEND_REQUEST_ACCEPTED',
  'SPACE_INVITE_CREATED',
  'SPACE_INVITE_ACCEPTED',
  'COMMUNITY_JOIN_REQUESTED',
  'COMMUNITY_JOIN_APPROVED',
  'COMMENT_CREATED',
  'REPLY_CREATED',
  'POST_LIKED',
  'MENTIONED',
  'REPORT_RESOLVED',
]);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

export const notificationSchema = z.object({
  id: z.string(),
  type: notificationTypeSchema,
  actor: z.object({ id: z.string(), fullName: z.string(), avatarUrl: z.string().nullable() }).nullable(),
  postId: z.string().nullable(),
  /** F11b: bình luận vừa viết; 60 ký tự đầu của bình luận hoặc bài; số người thích (POST_LIKED). */
  commentId: z.string().nullable().default(null),
  excerpt: z.string().nullable().default(null),
  count: z.number().nullable().default(null),
  /** F11b, REPORT_RESOLVED: loại và tên nội dung đã báo cáo, kết luận của admin. */
  targetType: z.enum(['POST', 'COMMENT', 'USER', 'SPACE']).nullable().default(null),
  outcome: z.enum(['RESOLVED', 'REJECTED']).nullable().default(null),
  label: z.string().nullable().default(null),
  spaceId: z.string().nullable(),
  /** Thông báo của cộng đồng (xin vào / được duyệt). */
  communityId: z.string().nullable().default(null),
  groupName: z.string(),
  read: z.boolean(),
  createdAt: z.string(),
});
export type Notification = z.infer<typeof notificationSchema>;

export const notificationPageSchema = z.object({
  items: z.array(notificationSchema),
  nextCursor: z.string().nullable(),
  unreadCount: z.number(),
});
export type NotificationPage = z.infer<typeof notificationPageSchema>;

export const unreadSchema = z.object({ unreadCount: z.number() });

/** Nội dung đã báo cáo. Nhãn của bình luận do BE đặt sẵn dạng "Bình luận ở bài “…”". */
function reportedThing({ targetType, label }: Notification): string {
  const name = label ?? '';
  if (targetType === 'COMMENT') return name.charAt(0).toLowerCase() + name.slice(1);
  const kind = targetType === 'USER' ? 'người dùng' : targetType === 'SPACE' ? 'nhóm' : 'bài';
  return `${kind} “${name}”`;
}

/** Câu hiển thị: phần in đậm (người, nhóm) tách riêng để component tự định dạng. */
export function describe(n: Notification): { actor: string; before: string; group: string; after: string } {
  const actor = n.actor?.fullName ?? 'Một người dùng';
  switch (n.type) {
    case 'JOIN_REQUEST_CREATED':
      return { actor, before: ' muốn tham gia ', group: n.groupName, after: '' };
    case 'JOIN_REQUEST_ACCEPTED':
      return { actor, before: ' đã nhận bạn vào ', group: n.groupName, after: '' };
    case 'JOIN_REQUEST_REJECTED':
      return { actor: '', before: 'Yêu cầu tham gia ', group: n.groupName, after: ' chưa được chấp nhận' };
    case 'INVITATION_CREATED':
      return { actor, before: ' mời bạn vào ', group: n.groupName, after: '' };
    case 'INVITATION_ACCEPTED':
      return { actor, before: ' đã nhận lời mời vào ', group: n.groupName, after: '' };
    case 'FRIEND_REQUEST_CREATED':
      return { actor, before: ' đã gửi lời mời kết bạn', group: '', after: '' };
    case 'FRIEND_REQUEST_ACCEPTED':
      return { actor, before: ' đã chấp nhận lời mời kết bạn', group: '', after: '' };
    case 'SPACE_INVITE_CREATED':
      return { actor, before: ' mời bạn vào không gian nhóm ', group: n.groupName, after: '' };
    case 'SPACE_INVITE_ACCEPTED':
      return { actor, before: ' đã vào ', group: n.groupName, after: ' theo lời mời của bạn' };
    case 'COMMUNITY_JOIN_REQUESTED':
      return { actor, before: ' xin tham gia cộng đồng ', group: n.groupName, after: '' };
    case 'COMMUNITY_JOIN_APPROVED':
      return { actor, before: ' đã duyệt bạn vào cộng đồng ', group: n.groupName, after: '' };
    case 'COMMENT_CREATED':
      return { actor, before: ` đã bình luận bài của bạn: “${n.excerpt ?? ''}”`, group: '', after: '' };
    case 'REPLY_CREATED':
      return { actor, before: ` đã trả lời bình luận của bạn: “${n.excerpt ?? ''}”`, group: '', after: '' };
    case 'POST_LIKED': {
      const others = (n.count ?? 1) - 1;
      return { actor, before: `${others > 0 ? ` và ${others} người khác` : ''} đã thích bài của bạn: “${n.excerpt ?? ''}”`, group: '', after: '' };
    }
    case 'MENTIONED':
      return { actor, before: ` đã nhắc tên bạn trong bài: “${n.excerpt ?? ''}”`, group: '', after: '' };
    case 'REPORT_RESOLVED':
      return {
        actor: '',
        before: 'Báo cáo của bạn về ',
        group: reportedThing(n),
        after: n.outcome === 'REJECTED' ? ' đã được xem xét: không vi phạm' : ' đã được xử lý',
      };
  }
}

/** Bấm vào thông báo thì đi đâu. */
export function targetOf(n: Notification): string {
  if (n.type === 'COMMUNITY_JOIN_REQUESTED' && n.communityId) return `/communities/${n.communityId}?tab=members`;
  if (n.type === 'COMMUNITY_JOIN_APPROVED' && n.communityId) return `/communities/${n.communityId}`;
  if ((n.type === 'JOIN_REQUEST_ACCEPTED' || n.type === 'INVITATION_ACCEPTED' || n.type === 'SPACE_INVITE_ACCEPTED') && n.spaceId) {
    return `/spaces/${n.spaceId}`;
  }
  if ((n.type === 'COMMENT_CREATED' || n.type === 'REPLY_CREATED') && n.postId) {
    return `/posts/${n.postId}${n.commentId ? `#comment-${n.commentId}` : ''}`;
  }
  if ((n.type === 'JOIN_REQUEST_CREATED' || n.type === 'POST_LIKED' || n.type === 'MENTIONED') && n.postId) return `/posts/${n.postId}`;
  if (n.type === 'REPORT_RESOLVED') return '/notifications'; // nội dung có thể đã bị gỡ, không có nơi nào để mở
  if (n.type === 'FRIEND_REQUEST_CREATED') return '/me/requests?tab=friends';
  if (n.type === 'FRIEND_REQUEST_ACCEPTED' && n.actor) return `/users/${n.actor.id}`;
  return '/me/requests';
}
