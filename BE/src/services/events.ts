import { notify } from './notification.service.js';

/**
 * Sự kiện nghiệp vụ cần báo cho một người (BR-F07-10). F11 lưu thành thông báo và đẩy realtime.
 * Chạy nền: lỗi ở đây không bao giờ làm hỏng thao tác chính, chỉ ghi log.
 */
export type DomainEvent = {
  type: 'JOIN_REQUEST_CREATED' | 'JOIN_REQUEST_ACCEPTED' | 'JOIN_REQUEST_REJECTED' | 'INVITATION_CREATED' | 'INVITATION_ACCEPTED';
  /** Người nhận thông báo. */
  to: string;
  /** Người gây ra sự kiện. */
  actorId: string;
  recruitmentId: string;
  spaceId?: string;
} & Record<string, unknown>;

const inFlight = new Set<Promise<void>>();

export function publishEvent(event: DomainEvent) {
  const job = notify(event)
    .catch((error: unknown) => console.error('[event] không lưu được thông báo', event.type, error))
    .finally(() => inFlight.delete(job));
  inFlight.add(job);
}

/** Chờ các thông báo đang ghi (seed, script) trước khi đóng kết nối DB. */
export async function flushEvents() {
  await Promise.all([...inFlight]);
}
