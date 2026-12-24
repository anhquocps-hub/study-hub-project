/**
 * Cộng đồng mẫu dùng chung cho communities-api.mock.ts và chat-api.mock.ts.
 * Trạng thái tham gia của từng người lưu trong sessionStorage (F5 vẫn còn, đóng tab là về mặc định).
 */
import type { Community, CommunityRole, Membership } from '../features/communities';

/** postCount tính từ kho bài mock lúc xem (communities-api.mock). */
export type CommunitySeed = Omit<Community, 'membership' | 'canJoin' | 'joinBlocker' | 'postCount' | 'myRole' | 'pendingCount'>;

const HCMUTE = { id: 'hcmute', shortName: 'HCMUTE' };
const UIT = { id: 'uit', shortName: 'UIT' };
const HCMUT = { id: 'hcmut', shortName: 'HCMUT' };

export const MOCK_COMMUNITIES: CommunitySeed[] = [
  {
    id: 'csdl-db01',
    name: 'Cơ sở dữ liệu (CSDL DB01)',
    type: 'SUBJECT',
    visibility: 'SCHOOL_ONLY',
    university: HCMUTE,
    subjectCode: 'IT204',
    memberCount: 1240,
    description: 'Trao đổi bài tập lớn, giải đáp SQL/NoSQL và chuẩn hóa dữ liệu cùng giảng viên, trợ giảng môn IT204.',
  },
  {
    id: 'web-nang-cao',
    name: 'Lập trình Web Nâng cao',
    type: 'SUBJECT',
    visibility: 'PUBLIC',
    university: HCMUTE,
    subjectCode: 'SE302',
    memberCount: 486,
    description: 'React, Node.js, triển khai web và review đồ án môn SE302.',
  },
  {
    id: 'dsa',
    name: 'Cấu trúc dữ liệu & Giải thuật',
    type: 'SUBJECT',
    visibility: 'PUBLIC',
    university: HCMUTE,
    subjectCode: 'DSA201',
    memberCount: 932,
    description: 'Luyện giải thuật, chia sẻ đề thi và lời giải các năm trước.',
  },
  {
    id: 'sv-hcmute',
    name: 'Sinh viên HCMUTE',
    type: 'UNIVERSITY',
    visibility: 'SCHOOL_ONLY',
    university: HCMUTE,
    subjectCode: null,
    memberCount: 15320,
    description: 'Cộng đồng chung của sinh viên ĐH Sư phạm Kỹ thuật TP.HCM: thông báo, sự kiện, hỏi đáp.',
  },
  {
    id: 'sv-uit',
    name: 'Sinh viên UIT',
    type: 'UNIVERSITY',
    visibility: 'SCHOOL_ONLY',
    university: UIT,
    subjectCode: null,
    memberCount: 11870,
    description: 'Cộng đồng chung của sinh viên ĐH Công nghệ Thông tin – ĐHQG-HCM.',
  },
  {
    id: 'hdh-hcmut',
    name: 'Hệ điều hành (HCMUT)',
    type: 'SUBJECT',
    visibility: 'SCHOOL_ONLY',
    university: HCMUT,
    subjectCode: 'CO2017',
    memberCount: 640,
    description: 'Thảo luận bài tập lớn và lab Hệ điều hành của ĐH Bách khoa.',
  },
  {
    id: 'react-vn',
    name: 'React Developers Việt Nam',
    type: 'INTEREST',
    visibility: 'PUBLIC',
    university: null,
    subjectCode: null,
    memberCount: 4210,
    description: 'Chia sẻ kinh nghiệm React, Next.js và hệ sinh thái frontend cho sinh viên mọi trường.',
  },
  {
    id: 'dotnet-beginners',
    name: '.NET Beginners',
    type: 'INTEREST',
    visibility: 'PUBLIC',
    university: null,
    subjectCode: null,
    memberCount: 1380,
    description: 'Học C# và ASP.NET Core từ con số 0, có buổi code cùng nhau mỗi tuần.',
  },
  {
    id: 'ai-ml',
    name: 'AI / Machine Learning',
    type: 'INTEREST',
    visibility: 'PRIVATE',
    university: null,
    subjectCode: null,
    memberCount: 860,
    description: 'Nhóm đọc paper và làm project ML. Cần duyệt để đảm bảo thành viên tích cực.',
  },
  {
    id: 'nckh-cntt',
    name: 'Nhóm NCKH Khoa CNTT',
    type: 'INTEREST',
    visibility: 'PRIVATE',
    university: HCMUTE,
    subjectCode: null,
    memberCount: 74,
    description: 'Sinh viên làm nghiên cứu khoa học cùng giảng viên khoa CNTT. Thành viên do ban điều hành duyệt.',
  },
];

const KEY = 'study-hub-mock-community-membership';

/** Trạng thái mặc định của tài khoản demo, để màn hình có đủ các trường hợp. */
const DEMO_DEFAULT: Record<string, Membership> = {
  'csdl-db01': 'MEMBER',
  'web-nang-cao': 'MEMBER',
  dsa: 'MEMBER',
  'nckh-cntt': 'PENDING',
};

/** Người khác trong cộng đồng demo làm chủ (web-nang-cao): 2 thành viên, 2 người đang xin vào — đủ để thử tab Thành viên. */
const SEED_MEMBERSHIPS: Record<string, Record<string, Membership>> = {
  'u-minh-tuan': { 'web-nang-cao': 'MEMBER' },
  'u-tran-thi-nga': { 'web-nang-cao': 'MEMBER' },
  'u-le-van-t': { 'web-nang-cao': 'PENDING' },
  'u-pham-h': { 'web-nang-cao': 'PENDING' },
};

type Store = Record<string, Record<string, Membership>>;

function load(): Store {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Store;
  } catch {
    return {};
  }
}

export const mockMemberships = {
  of(userId: string): Record<string, Membership> {
    return load()[userId] ?? (userId === 'u-demo' ? { ...DEMO_DEFAULT } : { ...(SEED_MEMBERSHIPS[userId] ?? {}) });
  },
  set(userId: string, communityId: string, membership: Membership) {
    const store = load();
    const mine = store[userId] ?? mockMemberships.of(userId);
    if (membership === 'NONE') delete mine[communityId];
    else mine[communityId] = membership;
    store[userId] = mine;
    sessionStorage.setItem(KEY, JSON.stringify(store));
  },
};

const BAN_KEY = 'study-hub-mock-community-bans';
/** Người bị chặn, theo cộng đồng (giống bản ghi BANNED của BE). */
type BanStore = Record<string, string[]>;

function loadBans(): BanStore {
  try {
    return JSON.parse(sessionStorage.getItem(BAN_KEY) ?? '{}') as BanStore;
  } catch {
    return {};
  }
}

export const mockBans = {
  list(communityId: string): string[] {
    return loadBans()[communityId] ?? [];
  },
  has(communityId: string, userId: string) {
    return mockBans.list(communityId).includes(userId);
  },
  set(communityId: string, userId: string, banned: boolean) {
    const store = loadBans();
    const rest = (store[communityId] ?? []).filter((id) => id !== userId);
    store[communityId] = banned ? [...rest, userId] : rest;
    sessionStorage.setItem(BAN_KEY, JSON.stringify(store));
  },
};

const ROLE_KEY = 'study-hub-mock-community-roles';
/** Vai trò khác MEMBER, theo cộng đồng → người. Không có trong bảng = MEMBER. */
type RoleStore = Record<string, Record<string, CommunityRole>>;
const ROLE_DEFAULT: RoleStore = { 'web-nang-cao': { 'u-demo': 'OWNER' } };

function loadRoles(): RoleStore {
  try {
    return (JSON.parse(sessionStorage.getItem(ROLE_KEY) ?? 'null') as RoleStore | null) ?? structuredClone(ROLE_DEFAULT);
  } catch {
    return structuredClone(ROLE_DEFAULT);
  }
}

export const mockRoles = {
  of(communityId: string, userId: string): CommunityRole {
    return loadRoles()[communityId]?.[userId] ?? 'MEMBER';
  },
  set(communityId: string, userId: string, role: CommunityRole) {
    const store = loadRoles();
    const roles = (store[communityId] ??= {});
    if (role === 'MEMBER') delete roles[userId];
    else roles[userId] = role;
    sessionStorage.setItem(ROLE_KEY, JSON.stringify(store));
  },
};
