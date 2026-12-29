// Dữ liệu giả cho xác minh trường (F14). Lưu trong sessionStorage của tab, giống mock-db.
import { mockSeedUniversityOf } from './mock-db';

const KEY = 'study-hub-mock-school';

/** Mã đúng của mock: mọi lần gửi đều là mã này. */
export const MOCK_SCHOOL_CODE = '123456';

export const MOCK_SCHOOL_DOMAINS: Record<string, string[]> = {
  uit: ['gm.uit.edu.vn'],
  hcmus: ['student.hcmus.edu.vn'],
  hcmut: ['hcmut.edu.vn'],
  hcmute: ['student.hcmute.edu.vn'],
  ueh: ['st.ueh.edu.vn'],
  ussh: ['hcmussh.edu.vn'],
};

interface Challenge {
  universityId: string;
  email: string;
  sentAt: number;
  expiresAt: number;
  attempts: number;
}

export interface MockVerification {
  universityId: string;
  email: string;
  verifiedAt: string;
}

interface Store {
  domains: Record<string, string[]>;
  verified: Record<string, MockVerification>;
  /** Tài khoản mẫu đã gỡ / bị thu hồi xác minh mặc định. */
  removed: string[];
  challenges: Record<string, Challenge>;
}

function load(): Store {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Store;
  } catch {
    // dữ liệu hỏng: dựng lại từ đầu
  }
  return { domains: { ...MOCK_SCHOOL_DOMAINS }, verified: {}, removed: [], challenges: {} };
}

export const mockSchool = {
  read: load,
  update(change: (store: Store) => void) {
    const store = load();
    change(store);
    sessionStorage.setItem(KEY, JSON.stringify(store));
    return store;
  },
  /** Bản ghi xác minh (có thể cho trường cũ), kể cả xác minh mặc định của tài khoản mẫu. */
  verificationOf(userId: string, store = load()): MockVerification | null {
    if (store.verified[userId]) return store.verified[userId];
    const seedUniversity = mockSeedUniversityOf(userId);
    if (!seedUniversity || store.removed.includes(userId)) return null;
    const domain = MOCK_SCHOOL_DOMAINS[seedUniversity]?.[0] ?? 'example.edu.vn';
    return { universityId: seedUniversity, email: `${userId}@${domain}`, verifiedAt: '2026-09-01T00:00:00.000Z' };
  },
  remove(store: Store, userId: string) {
    delete store.verified[userId];
    if (!store.removed.includes(userId)) store.removed.push(userId);
  },
  /** Đã xác minh đúng trường đang chọn. */
  isVerified(userId: string, universityId: string | null | undefined): boolean {
    return !!universityId && this.verificationOf(userId)?.universityId === universityId;
  },
};
