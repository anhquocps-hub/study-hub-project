import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { Role } from '@prisma/client';
import { io as connect } from 'socket.io-client';
import { initRealtime } from '../services/realtime.js';
import { signAccessToken } from '../utils/jwt.js';

/** Kết nối socket với cookie cho trước; trả 'connected' hoặc mã lỗi server gửi về. */
function handshake(url: string, cookie: string): Promise<string> {
  return new Promise((resolve) => {
    const socket = connect(url, { transports: ['websocket'], reconnection: false, forceNew: true, extraHeaders: { cookie } });
    const finish = (result: string) => {
      clearTimeout(timer);
      socket.disconnect();
      resolve(result);
    };
    const timer = setTimeout(() => finish('timeout'), 3000);
    socket.on('connect', () => finish('connected'));
    socket.on('connect_error', (error: Error & { data?: { code?: string } }) => finish(error.data?.code ?? error.message));
  });
}

test('cookie accessToken sai định dạng chỉ bị từ chối kết nối, không làm dừng server', async () => {
  const server = http.createServer();
  const io = initRealtime(server);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    for (const cookie of ['accessToken=%', 'accessToken=%E0%A4%A', 'accessToken=khong-phai-jwt', 'khac=1']) {
      assert.equal(await handshake(url, cookie), 'AUTH_EXPIRED', cookie);
    }
    const token = signAccessToken({ userId: 'user-1', email: 'a@example.test', role: Role.USER });
    assert.equal(await handshake(url, `accessToken=${token}`), 'connected', 'server vẫn nhận kết nối hợp lệ');
  } finally {
    await io.close();
  }
});
