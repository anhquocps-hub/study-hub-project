/** Địa chỉ FE được phép gọi BE (biến CLIENT_ORIGIN), dùng chung cho CORS, API và socket. */
export function clientOrigin(): string {
  return (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/+$/, '');
}

/**
 * BR-F01-13: request do trang web khác gửi thì bị từ chối. Trình duyệt luôn gắn `Origin` khi trang khác gọi POST hay
 * mở WebSocket; không có `Origin` là công cụ như curl, test, vốn không mang theo cookie của người dùng.
 */
export function isAllowedOrigin(origin: string | undefined): boolean {
  return origin === undefined || origin === clientOrigin();
}
