/**
 * Cơ sở dữ liệu giả dùng chung cho các file *.mock.ts (chỉ chạy khi VITE_USE_MOCK_API=true).
 *
 * - Tài khoản và hồ sơ được lưu trong sessionStorage của tab, nên F5 vẫn còn.
 * - Mật khẩu chỉ giữ trong bộ nhớ, không ghi vào storage: tài khoản tự đăng ký sẽ không đăng nhập lại
 *   được sau khi F5 và đăng xuất. Tài khoản mẫu luôn dùng mật khẩu demo1234.
 * - Muốn về dữ liệu ban đầu: đóng tab hoặc xóa Session Storage trong DevTools.
 */
import type { Major, Subject, University } from '../features/academic';
import type { User } from '../features/auth';
import type { Profile } from '../features/profiles';
import { MOCK_DIRECTORY_ACCOUNTS } from './mock-directory';

const DB_KEY = 'unispace-mock-db';
const SESSION_KEY = 'unispace-mock-session';
export const MOCK_DEMO_PASSWORD = 'demo1234';

export const MOCK_UNIVERSITIES: University[] = [
  { id: 'hcmute', name: 'ĐH Sư phạm Kỹ thuật TP.HCM (HCMUTE)' },
  { id: 'uit', name: 'ĐH Công nghệ Thông tin – ĐHQG-HCM (UIT)' },
  { id: 'hcmut', name: 'ĐH Bách khoa – ĐHQG-HCM (HCMUT)' },
  { id: 'hcmus', name: 'ĐH Khoa học Tự nhiên – ĐHQG-HCM (HCMUS)' },
  { id: 'ueh', name: 'ĐH Kinh tế TP.HCM (UEH)' },
  { id: 'ussh', name: 'ĐH Khoa học Xã hội và Nhân văn – ĐHQG-HCM (USSH)' },
];

const IT_MAJORS: Major[] = [
  { id: 'se', name: 'Kỹ thuật phần mềm' },
  { id: 'cs', name: 'Khoa học máy tính' },
  { id: 'is', name: 'Hệ thống thông tin' },
  { id: 'ai', name: 'Trí tuệ nhân tạo' },
  { id: 'ns', name: 'An toàn thông tin' },
];

/** Ngành của mock; `archived` là ngành đã ẩn khỏi danh sách chọn (F14b). */
export type MockMajor = Major;

/** Ngành theo từng trường (mã trường → danh sách ngành). */
export const MOCK_MAJORS: Record<string, MockMajor[]> = {
  // Mỗi trường một bản sao: Admin sửa ngành của trường này không ảnh hưởng trường khác
  hcmute: structuredClone(IT_MAJORS),
  uit: structuredClone(IT_MAJORS),
  hcmut: structuredClone(IT_MAJORS),
  hcmus: structuredClone(IT_MAJORS),
  ueh: [
    { id: 'ba', name: 'Quản trị kinh doanh' },
    { id: 'mkt', name: 'Marketing' },
    { id: 'fin', name: 'Tài chính – Ngân hàng' },
  ],
  ussh: [
    { id: 'bc', name: 'Báo chí' },
    { id: 'tl', name: 'Tâm lý học' },
    { id: 'nna', name: 'Ngôn ngữ Anh' },
    { id: 'qhqt', name: 'Quan hệ quốc tế' },
  ],
};

const IT_SUBJECTS: Subject[] = [
  { id: 'it204', code: 'IT204', name: 'Cơ sở dữ liệu', credits: 3 },
  { id: 'se302', code: 'SE302', name: 'Lập trình Web nâng cao', credits: 3 },
  { id: 'dsa201', code: 'DSA201', name: 'Cấu trúc dữ liệu & Giải thuật', credits: 4 },
  { id: 'se402', code: 'SE402', name: 'Công nghệ phần mềm nâng cao', credits: 3 },
  { id: 'os203', code: 'OS203', name: 'Hệ điều hành', credits: 3 },
  { id: 'nt106', code: 'NT106', name: 'Mạng máy tính', credits: 3 },
  { id: 'oop101', code: 'OOP101', name: 'Lập trình hướng đối tượng', credits: 4 },
  { id: 'ma201', code: 'MA201', name: 'Xác suất thống kê', credits: 3 },
  { id: 'ai301', code: 'AI301', name: 'Trí tuệ nhân tạo', credits: 3 },
  { id: 'se347', code: 'SE347', name: 'Công nghệ Web và ứng dụng', credits: 3 },
];

const BUSINESS_SUBJECTS: Subject[] = [
  { id: 'mkt201', code: 'MKT201', name: 'Marketing căn bản', credits: 3 },
  { id: 'eco101', code: 'ECO101', name: 'Kinh tế vi mô', credits: 3 },
  { id: 'fin202', code: 'FIN202', name: 'Tài chính doanh nghiệp', credits: 3 },
  { id: 'mgt101', code: 'MGT101', name: 'Quản trị học', credits: 3 },
];

const HUMANITIES_SUBJECTS: Subject[] = [
  { id: 'nvx101', code: 'NVX101', name: 'Dẫn luận ngôn ngữ học', credits: 3 },
  { id: 'nvx102', code: 'NVX102', name: 'Tâm lý học đại cương', credits: 3 },
  { id: 'nvx103', code: 'NVX103', name: 'Xã hội học đại cương', credits: 3 },
  { id: 'nvx104', code: 'NVX104', name: 'Phương pháp nghiên cứu khoa học', credits: 3 },
  { id: 'nvx201', code: 'NVX201', name: 'Nhập môn báo chí', credits: 3 },
  { id: 'nvx202', code: 'NVX202', name: 'Lịch sử quan hệ quốc tế', credits: 3 },
];

/** Môn học theo ngành (mã ngành → danh sách môn). Mọi trường dùng chung danh sách mẫu này. */
export const MOCK_SUBJECTS: Record<string, Subject[]> = {
  se: IT_SUBJECTS,
  cs: IT_SUBJECTS,
  is: IT_SUBJECTS,
  ai: IT_SUBJECTS,
  ns: IT_SUBJECTS,
  ba: BUSINESS_SUBJECTS,
  mkt: BUSINESS_SUBJECTS,
  fin: BUSINESS_SUBJECTS,
  bc: HUMANITIES_SUBJECTS,
  tl: HUMANITIES_SUBJECTS,
  nna: HUMANITIES_SUBJECTS,
  qhqt: HUMANITIES_SUBJECTS,
};

export interface StoredAccount {
  email: string;
  role: User['role'];
  /** Trạng thái giống BE: BANNED thì không đăng nhập được. */
  status: 'ACTIVE' | 'BANNED';
  /** Ngày tạo tài khoản (ISO). */
  createdAt: string;
  profile: Profile;
}

const DEFAULT_CREATED_AT = '2024-09-01T00:00:00.000Z';

/** Tài khoản đăng nhập được (mật khẩu demo1234). */
const LOGIN_SEED: StoredAccount[] = [
  {
    email: 'demo@unispace.vn',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2024-09-05T02:30:00.000Z',
    profile: {
      userId: 'u-demo',
      fullName: 'Sinh viên Demo',
      avatarUrl: null,
      coverUrl: null,

      schoolVerified: false,
      studentId: '21110034',
      university: { id: 'hcmute', name: 'ĐH Sư phạm Kỹ thuật TP.HCM (HCMUTE)' },
      major: { id: 'se', name: 'Kỹ thuật phần mềm' },
      cohort: 'K21',
      bio: 'Sinh viên năm 3 ngành Kỹ thuật phần mềm. Thích làm web với React và TypeScript, đang tìm đồng đội Backend cho đồ án chuyên ngành.',
      skills: [
        { name: 'React', level: 'ADVANCED' },
        { name: 'TypeScript', level: 'INTERMEDIATE' },
        { name: 'Figma', level: 'INTERMEDIATE' },
        { name: 'Docker', level: 'BEGINNER' },
      ],
      interests: ['Web', 'UI/UX', 'EdTech'],
      links: { github: 'https://github.com/unispace-demo', linkedin: null, portfolio: 'https://unispace-demo.dev' },
      projects: [{ id: 'p-expense', name: 'Expense Tracker – Web quản lý chi tiêu sinh viên', role: 'Frontend Developer' }],
    },
  },
  {
    email: 'yennhi@unispace.vn',
    role: 'USER',
    status: 'ACTIVE',
    createdAt: '2024-09-12T08:10:00.000Z',
    profile: {
      userId: 'u-khac',
      fullName: 'Lê Hoàng Yến Nhi',
      avatarUrl: null,
      coverUrl: null,

      schoolVerified: false,
      studentId: '21110892',
      university: { id: 'hcmute', name: 'ĐH Sư phạm Kỹ thuật TP.HCM (HCMUTE)' },
      major: { id: 'se', name: 'Kỹ thuật phần mềm' },
      cohort: 'K21',
      bio: '',
      skills: [
        { name: 'Figma', level: 'ADVANCED' },
        { name: 'React', level: 'INTERMEDIATE' },
      ],
      interests: [],
      links: { github: null, linkedin: 'https://linkedin.com/in/yennhi-demo', portfolio: null },
      projects: [],
    },
  },
  {
    email: 'admin@unispace.vn',
    role: 'ADMIN',
    status: 'ACTIVE',
    createdAt: '2024-08-01T00:00:00.000Z',
    profile: {
      userId: 'u-admin',
      fullName: 'Quản trị viên UniSpace',
      avatarUrl: null,
      coverUrl: null,

      schoolVerified: false,
      studentId: null,
      university: { id: 'hcmute', name: 'ĐH Sư phạm Kỹ thuật TP.HCM (HCMUTE)' },
      major: { id: 'se', name: 'Kỹ thuật phần mềm' },
      cohort: null,
      bio: '',
      skills: [],
      interests: [],
      links: { github: null, linkedin: null, portfolio: null },
      projects: [],
    },
  },
];

const SEED: StoredAccount[] = [...LOGIN_SEED, ...MOCK_DIRECTORY_ACCOUNTS];

/** F14: tài khoản mẫu coi như đã xác minh trường gốc của mình (giống seed BE). */
export function mockSeedUniversityOf(userId: string): string | null {
  return SEED.find((account) => account.profile.userId === userId)?.profile.university?.id ?? null;
}

// Mật khẩu: chỉ trong bộ nhớ (xem ghi chú đầu file)
const passwords = new Map<string, string>(LOGIN_SEED.map((account) => [account.profile.userId, MOCK_DEMO_PASSWORD]));

function load(): StoredAccount[] {
  try {
    const raw = sessionStorage.getItem(DB_KEY);
    if (raw) {
      // Dữ liệu lưu từ phiên bản cũ có thể thiếu status/createdAt: điền mặc định.
      return (JSON.parse(raw) as Partial<StoredAccount>[]).map((account) => ({
        ...account,
        status: account.status ?? 'ACTIVE',
        createdAt: account.createdAt ?? DEFAULT_CREATED_AT,
      })) as StoredAccount[];
    }
  } catch {
    // dữ liệu hỏng: dùng lại dữ liệu mẫu
  }
  return structuredClone(SEED);
}

function save(accounts: StoredAccount[]) {
  sessionStorage.setItem(DB_KEY, JSON.stringify(accounts));
}

function toUser(account: StoredAccount): User {
  const { profile } = account;
  return {
    id: profile.userId,
    email: account.email,
    fullName: profile.fullName,
    role: account.role,
    profileCompleted: Boolean(profile.university && profile.major),
  };
}

export const mockDb = {
  delay(ms = 400) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  },

  findUserByEmail(email: string): User | null {
    const account = load().find((item) => item.email === email);
    return account ? toUser(account) : null;
  },

  findUserById(userId: string): User | null {
    const account = load().find((item) => item.profile.userId === userId);
    return account ? toUser(account) : null;
  },

  checkPassword(userId: string, password: string): boolean {
    return passwords.get(userId) === password;
  },

  createAccount(input: { email: string; password: string; profile: Profile }): User {
    const accounts = load();
    const account: StoredAccount = {
      email: input.email,
      role: 'USER',
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      profile: input.profile,
    };
    accounts.push(account);
    save(accounts);
    passwords.set(input.profile.userId, input.password);
    return toUser(account);
  },

  /**
   * Đảm bảo có tài khoản mock cho một người dùng đến từ BE thật (khi auth gọi API thật nhưng bảng tin/chat
   * vẫn mock). Tài khoản này không có mật khẩu mock.
   */
  ensureAccount(user: User) {
    const accounts = load();
    if (accounts.some((item) => item.profile.userId === user.id)) return;
    accounts.push({
      email: user.email,
      role: user.role,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
      profile: {
        userId: user.id,
        fullName: user.fullName,
        avatarUrl: null,
        coverUrl: null,

        schoolVerified: false,
        studentId: null,
        university: null,
        major: null,
        cohort: null,
        bio: '',
        skills: [],
        interests: [],
        links: { github: null, linkedin: null, portfolio: null },
        projects: [],
      },
    });
    save(accounts);
  },

  listAccounts(): StoredAccount[] {
    return load();
  },

  getAccount(userId: string): StoredAccount | null {
    return load().find((item) => item.profile.userId === userId) ?? null;
  },

  updateAccount(userId: string, patch: Partial<Pick<StoredAccount, 'role' | 'status'>>): StoredAccount | null {
    const accounts = load();
    const account = accounts.find((item) => item.profile.userId === userId);
    if (!account) return null;
    Object.assign(account, patch);
    save(accounts);
    return account;
  },

  getProfile(userId: string): Profile | null {
    return load().find((item) => item.profile.userId === userId)?.profile ?? null;
  },

  saveProfile(profile: Profile): Profile {
    const accounts = load();
    const account = accounts.find((item) => item.profile.userId === profile.userId);
    if (account) account.profile = profile;
    save(accounts);
    return profile;
  },

  session: {
    getUserId(): string | null {
      return sessionStorage.getItem(SESSION_KEY);
    },
    start(userId: string) {
      sessionStorage.setItem(SESSION_KEY, userId);
    },
    end() {
      sessionStorage.removeItem(SESSION_KEY);
    },
  },
};
