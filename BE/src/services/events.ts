/**
 * Sự kiện cho thông báo (BR-F04-15, BR-F07-10). F11 chưa có nên chỉ ghi log;
 * lỗi ở đây không bao giờ làm hỏng thao tác chính.
 */
export type DomainEvent = { type: string; to: string } & Record<string, unknown>;

export function publishEvent(event: DomainEvent) {
  try {
    if (process.env.NODE_ENV !== 'test') console.info('[event]', JSON.stringify(event));
  } catch {
    // bỏ qua
  }
}
