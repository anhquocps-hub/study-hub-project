/**
 * Giới hạn đăng nhập sai (BR-F01-11). Đếm trong bộ nhớ của tiến trình: đủ cho một máy chủ;
 * chạy nhiều tiến trình thì mỗi tiến trình đếm riêng (ghi trong spec F01).
 *
 * Hai lớp:
 * - Theo cặp email + IP: sai `maxFails` lần trong `windowMs` thì khóa cặp đó `lockMs`. Khóa theo cặp (không theo
 *   riêng email) để kẻ khác không thể cố ý nhập sai mà khóa tài khoản của người khác ở máy khác.
 * - Theo IP: sai `ipMaxFails` lần (với bất kỳ email nào) trong `windowMs` thì khóa IP đó `lockMs`,
 *   chặn dò mật khẩu trên nhiều tài khoản.
 * Đăng nhập đúng thì xóa bộ đếm của cặp email + IP (không xóa bộ đếm IP).
 *
 * Lớp IP bỏ qua địa chỉ loopback: máy dev / CI chạy test từ localhost, và khi đứng sau reverse proxy cùng máy mà
 * chưa bật TRUST_PROXY thì mọi request đều mang IP của proxy; khóa IP lúc đó sẽ khóa cả trang.
 */
export function isLoopback(ip: string): boolean {
  return ip === '::1' || ip.startsWith('127.') || ip.startsWith('::ffff:127.');
}

export interface ThrottleConfig {
  maxFails: number;
  ipMaxFails: number;
  windowMs: number;
  lockMs: number;
}

interface Counter {
  /** Thời điểm các lần sai còn trong cửa sổ. */
  fails: number[];
  lockedUntil: number;
}

const MINUTE = 60_000;

export function throttleConfigFromEnv(env: NodeJS.ProcessEnv = process.env): ThrottleConfig {
  const num = (value: string | undefined, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const minutes = num(env.LOGIN_LOCK_MINUTES, 15);
  return {
    maxFails: num(env.LOGIN_MAX_FAILS, 5),
    ipMaxFails: num(env.LOGIN_IP_MAX_FAILS, 30),
    windowMs: minutes * MINUTE,
    lockMs: minutes * MINUTE,
  };
}

export class LoginThrottle {
  private readonly pairs = new Map<string, Counter>();
  private readonly ips = new Map<string, Counter>();

  constructor(
    private readonly config: ThrottleConfig,
    private readonly now: () => number = Date.now,
  ) {}

  private static pairKey(email: string, ip: string) {
    return `${email.trim().toLowerCase()}|${ip}`;
  }

  /** Còn bị khóa bao lâu (ms); 0 = được thử. */
  lockedFor(email: string, ip: string): number {
    const t = this.now();
    const until = Math.max(
      this.pairs.get(LoginThrottle.pairKey(email, ip))?.lockedUntil ?? 0,
      isLoopback(ip) ? 0 : (this.ips.get(ip)?.lockedUntil ?? 0),
    );
    return Math.max(0, until - t);
  }

  recordFailure(email: string, ip: string): void {
    this.bump(this.pairs, LoginThrottle.pairKey(email, ip), this.config.maxFails);
    this.bump(this.ips, ip, this.config.ipMaxFails);
  }

  recordSuccess(email: string, ip: string): void {
    this.pairs.delete(LoginThrottle.pairKey(email, ip));
  }

  /** Số lần còn được sai trước khi cặp email + IP bị khóa. */
  remaining(email: string, ip: string): number {
    const counter = this.pairs.get(LoginThrottle.pairKey(email, ip));
    return Math.max(0, this.config.maxFails - (counter ? this.live(counter).length : 0));
  }

  /** Bỏ các bộ đếm đã hết hạn, gọi định kỳ để Map không phình mãi. */
  sweep(): void {
    for (const map of [this.pairs, this.ips]) {
      for (const [key, counter] of map) {
        if (counter.lockedUntil <= this.now() && this.live(counter).length === 0) map.delete(key);
      }
    }
  }

  private live(counter: Counter) {
    const from = this.now() - this.config.windowMs;
    return counter.fails.filter((at) => at > from);
  }

  private bump(map: Map<string, Counter>, key: string, limit: number) {
    const t = this.now();
    const counter = map.get(key) ?? { fails: [], lockedUntil: 0 };
    counter.fails = [...this.live(counter), t];
    if (counter.fails.length >= limit) {
      counter.lockedUntil = t + this.config.lockMs;
      counter.fails = [];
    }
    map.set(key, counter);
  }
}
