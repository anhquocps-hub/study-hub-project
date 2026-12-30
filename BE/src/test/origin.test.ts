import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { Role } from '@prisma/client';
import type { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { app } from '../app.js';
import { initRealtime, setPresenceListener } from '../services/realtime.js';
import { signAccessToken } from '../utils/jwt.js';
import { clientOrigin, isAllowedOrigin } from '../utils/origin.js';

const FE = clientOrigin();
/** Trang lạ, tên miền gần giống, và trang bị ẩn nguồn (iframe sandbox gửi "null"). */
const FOREIGN = ['https://evil.example', `${FE}.evil.example`, 'null'];

let url: string;
let io: Server;
before(async () => {
  setPresenceListener(() => undefined); // test này không cần database
  const server = http.createServer(app);
  io = initRealtime(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => io.close());

const call = (method: string, path: string, origin?: string) =>
  fetch(url + path, { method, headers: origin === undefined ? {} : { origin } });

test('AC-F01-17: request ghi dữ liệu từ trang khác → 403 ORIGIN_NOT_ALLOWED', async () => {
  for (const origin of FOREIGN) {
    for (const [method, path] of [['POST', '/auth/logout'], ['PUT', '/posts/x/save'], ['PATCH', '/profiles/me'], ['DELETE', '/posts/x']]) {
      const res = await call(method, path, origin);
      assert.equal(res.status, 403, `${method} ${origin}`);
      assert.equal(((await res.json()) as { code: string }).code, 'ORIGIN_NOT_ALLOWED');
    }
  }
});

test('AC-F01-17: trang UniSpace và công cụ không gửi Origin vẫn gọi được; request chỉ đọc không bị chặn ở bước này', async () => {
  // Đăng xuất khi chưa có phiên: 204, không cần database
  assert.equal((await call('POST', '/auth/logout', FE)).status, 204);
  assert.equal((await call('POST', '/auth/logout')).status, 204);

  const read = await call('GET', '/auth/me', FOREIGN[0]);
  assert.equal(read.status, 401);
  assert.notEqual(read.headers.get('access-control-allow-origin'), FOREIGN[0], 'trang khác không đọc được kết quả');

  const preflight = await call('OPTIONS', '/auth/login', FE);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), FE);
});

/** Kết nối bằng phiên hợp lệ; true nếu được nhận. */
function canConnect(transport: 'websocket' | 'polling', origin?: string): Promise<boolean> {
  const token = signAccessToken({ userId: 'user-1', email: 'a@example.test', role: Role.USER });
  return new Promise((resolve, reject) => {
    const socket = connect(url, {
      transports: [transport],
      reconnection: false,
      forceNew: true,
      extraHeaders: { cookie: `accessToken=${token}`, ...(origin !== undefined && { origin }) },
    });
    const finish = (settle: () => void) => {
      clearTimeout(timer);
      socket.disconnect();
      settle();
    };
    const timer = setTimeout(() => finish(() => reject(new Error('hết thời gian chờ'))), 5000);
    socket.on('connect', () => finish(() => resolve(true)));
    socket.on('connect_error', () => finish(() => resolve(false)));
  });
}

test('AC-F01-18: socket từ trang khác bị từ chối dù có phiên hợp lệ; trang UniSpace kết nối được', async () => {
  for (const transport of ['websocket', 'polling'] as const) {
    for (const origin of FOREIGN) assert.equal(await canConnect(transport, origin), false, `${transport} ${origin}`);
    assert.equal(await canConnect(transport, FE), true, transport);
    assert.equal(await canConnect(transport), true, `${transport}, không có Origin`);
  }
});

test('CLIENT_ORIGIN thừa dấu / ở cuối vẫn khớp với Origin của trình duyệt', () => {
  const saved = process.env.CLIENT_ORIGIN;
  try {
    process.env.CLIENT_ORIGIN = 'https://unispace.example/';
    assert.equal(isAllowedOrigin('https://unispace.example'), true);
    assert.equal(isAllowedOrigin('http://unispace.example'), false, 'khác http / https');
  } finally {
    if (saved === undefined) delete process.env.CLIENT_ORIGIN;
    else process.env.CLIENT_ORIGIN = saved;
  }
});
