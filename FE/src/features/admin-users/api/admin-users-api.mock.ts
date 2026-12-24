/**
 * Mock Admin Users API, dùng khi VITE_USE_MOCK_API=true.
 * Cùng tên hàm và kiểu trả về với admin-users-api.ts. Dữ liệu lấy từ src/test/mock-db.ts (tài khoản) và
 * src/test/mock-directory.ts (trường mở rộng), nên khóa tài khoản ở đây thì tài khoản đó không đăng nhập được nữa.
 */
import { ApiError } from '../../../services/http-client';
import { mockSchool } from '../../../test/mock-school';
import { MOCK_DIRECTORY_STATS, MOCK_USER_EXTRAS } from '../../../test/mock-directory';
import { mockDb, type StoredAccount } from '../../../test/mock-db';
import {
  EMPTY_EXTRAS,
  type AdminUser,
  type AdminUserDetail,
  type DirectoryStats,
  type UserListQuery,
  type UserListResult,
  type UserPatchResult,
  type ProfileImageKind,
  type UserRole,
  type UserStatus,
} from '../model/admin-user-schemas';

/** Ảnh admin đã gỡ: ảnh mẫu trong MOCK_USER_EXTRAS không hiện lại. */
const clearedAvatars = new Set<string>();

/** Hạn khóa tạm thời theo id người dùng (BR-F12-15), chỉ sống trong bộ nhớ của tab. */
const bannedUntil = new Map<string, string>();

/** BR-F12-16: khóa tạm thời hết hạn thì mở lại trước khi đọc. */
function liftExpired(account: StoredAccount) {
  const until = bannedUntil.get(account.profile.userId);
  if (account.status === 'BANNED' && until && Date.parse(until) <= Date.now()) {
    bannedUntil.delete(account.profile.userId);
    mockDb.updateAccount(account.profile.userId, { status: 'ACTIVE' });
    account.status = 'ACTIVE';
  }
  return account;
}

function toAdminUser(account: StoredAccount): AdminUser {
  const { profile } = account;
  return {
    id: profile.userId,
    email: account.email,
    fullName: profile.fullName,
    studentId: profile.studentId,
    role: account.role,
    status: account.status,
    bannedUntil: account.status === 'BANNED' ? (bannedUntil.get(profile.userId) ?? null) : null,
    profileCompleted: Boolean(profile.university && profile.major),
    createdAt: account.createdAt,
    university: profile.university,
    ...(MOCK_USER_EXTRAS[profile.userId] ?? EMPTY_EXTRAS),
  };
}

export async function listUsers(query: UserListQuery, signal?: AbortSignal): Promise<UserListResult> {
  void signal;
  await mockDb.delay(300);
  const keyword = query.search.trim().toLowerCase();

  const matched = mockDb
    .listAccounts()
    .map(liftExpired)
    .filter((account) => !query.universityId || account.profile.university?.id === query.universityId)
    .filter((account) => !query.role || account.role === query.role)
    .filter((account) => !query.status || account.status === query.status)
    .filter(
      (account) =>
        !keyword ||
        [account.profile.fullName, account.email, account.profile.studentId ?? ''].some((field) =>
          field.toLowerCase().includes(keyword),
        ),
    )
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  const page = Math.max(1, query.page);
  const start = (page - 1) * query.limit;
  return {
    items: matched.slice(start, start + query.limit).map(toAdminUser),
    pagination: {
      page,
      limit: query.limit,
      total: matched.length,
      totalPages: Math.ceil(matched.length / query.limit),
    },
  };
}

/** Chi tiết theo thiết kế cho Minh Tuấn; người khác sinh từ dữ liệu sẵn có. */
function buildDetail(user: AdminUser): AdminUserDetail {
  const isDesignUser = user.id === 'u-minh-tuan';
  const seed = [...user.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const school = mockSchool.verificationOf(user.id);
  const profile = mockDb.getProfile(user.id);
  return {
    ...user,
    avatarUrl: clearedAvatars.has(user.id) ? null : (profile?.avatarUrl ?? user.avatarUrl),
    coverUrl: profile?.coverUrl ?? null,
    schoolVerification:
      school && school.universityId === user.university?.id ? { email: school.email, verifiedAt: school.verifiedAt } : null,
    stats: isDesignUser
      ? { spaces: 12, posts: 34, reports: 0 }
      : { spaces: seed % 9, posts: seed % 41, reports: user.status === 'BANNED' ? 3 + (seed % 5) : 0 },
    verification: [
      { label: 'Trường đào tạo', value: user.university?.name ?? '—' },
      { label: 'Khoa chuyên môn', value: user.faculty ?? '—' },
      { label: 'Lớp sinh hoạt', value: user.className ?? '—' },
      { label: 'Căn cước / Định danh', value: `0792010${String(seed).padStart(4, '0').slice(-4)}****` },
    ],
    spaces: [
      { id: 's-datn', name: 'Đồ Án Tốt Nghiệp CNTT 2024', role: 'Team Leader', members: 4, tag: 'Đang tuyển' },
      { id: 's-gdsc', name: 'CLB Học thuật Google DSC HCMUTE', role: 'Core Member', members: 250, tag: 'Guild' },
      { id: 's-csdl', name: 'Ôn Thi Cuối Kỳ - Cơ Sở Dữ Liệu IT204', role: 'Thành viên', members: 82, tag: 'Lớp học' },
    ].slice(0, isDesignUser ? 3 : 1 + (seed % 3)),
    recentPosts: [
      {
        id: 'p-hackathon',
        title: '[Tìm Đồng Đội Hackathon] Cần 01 Backend Golang',
        excerpt:
          'Chào anh em, team mình đang hoàn thiện prototype app chia sẻ tài liệu ôn thi cho HCMUTE, hiện đã có 2 FE React và 1 Designer, cần 1 bạn backend cứng Golang/Postgres...',
        at: 'Hôm qua 21:04',
        likes: 24,
        comments: 8,
        status: 'Hợp lệ',
      },
      {
        id: 'p-nestjs',
        title: 'Chia sẻ source code mẫu Microservices với NestJS',
        excerpt: 'Link GitHub demo và slide giải thích kiến trúc Clean Architecture dành cho sinh viên IT...',
        at: '14/10 10:15',
        likes: 12,
        comments: 3,
        status: 'Hợp lệ',
      },
    ],
  };
}

export async function getUserById(id: string, signal?: AbortSignal): Promise<AdminUserDetail> {
  void signal;
  await mockDb.delay(300);
  const account = mockDb.getAccount(id);
  if (!account) throw new ApiError(404, 'Không tìm thấy người dùng này.');
  return buildDetail(toAdminUser(liftExpired(account)));
}

function assertNotSelf(id: string) {
  if (id === mockDb.session.getUserId()) {
    throw new ApiError(400, 'Bạn không thể thao tác trên tài khoản của chính mình.');
  }
}

function patchAccount(id: string, patch: Partial<Pick<StoredAccount, 'role' | 'status'>>): UserPatchResult {
  const account = mockDb.updateAccount(id, patch);
  if (!account) throw new ApiError(404, 'Không tìm thấy người dùng.');
  return { id, role: account.role, status: account.status, bannedUntil: account.status === 'BANNED' ? (bannedUntil.get(id) ?? null) : null };
}

export async function updateUserStatus(id: string, status: UserStatus, durationDays?: number): Promise<UserPatchResult> {
  await mockDb.delay(400);
  assertNotSelf(id);
  if (durationDays !== undefined && status !== 'BANNED') throw new ApiError(400, 'Chỉ khóa tài khoản mới có thời hạn.');
  if (durationDays !== undefined && (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 30)) {
    throw new ApiError(400, 'Thời hạn khóa không hợp lệ.');
  }
  if (durationDays === undefined) bannedUntil.delete(id);
  else bannedUntil.set(id, new Date(Date.now() + durationDays * 86_400_000).toISOString());
  return patchAccount(id, { status });
}

export async function removeProfileImage(id: string, kind: ProfileImageKind): Promise<void> {
  await mockDb.delay(300);
  const profile = mockDb.getProfile(id);
  if (!profile) throw new ApiError(404, 'Không tìm thấy người dùng.');
  mockDb.saveProfile(kind === 'avatar' ? { ...profile, avatarUrl: null } : { ...profile, coverUrl: null });
  if (kind === 'avatar') clearedAvatars.add(id);
}

export async function updateUserRole(id: string, role: UserRole): Promise<UserPatchResult> {
  await mockDb.delay(400);
  assertNotSelf(id);
  return patchAccount(id, { role });
}

export async function getDirectoryStats(signal?: AbortSignal): Promise<DirectoryStats | null> {
  void signal;
  await mockDb.delay(200);
  return MOCK_DIRECTORY_STATS;
}
