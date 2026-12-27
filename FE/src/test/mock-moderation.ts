/**
 * Kho dữ liệu giả cho F12 (báo cáo, kiểm duyệt bài, cộng đồng), dùng chung cho mock của `features/reports`
 * và `features/admin`: báo cáo gửi ở chế độ mock hiện ngay trong khu quản trị. Chỉ sống trong bộ nhớ của tab.
 */
import type {
  AdminCommunity,
  AdminPost,
  AdminReport,
  ModerationAction,
  ReportReason,
  ReportTargetType,
  UserSummary,
} from '../features/admin/model/admin-schemas';

const person = (id: string, fullName: string, universityName = 'HCMUTE'): UserSummary => ({ id, fullName, avatarUrl: null, universityName });

export const MOCK_PEOPLE = {
  admin: person('u-admin', 'Quản trị viên'),
  minh: person('u-minh-tuan', 'Minh Tuấn'),
  lan: person('u-lan', 'Nguyễn Thị Lan'),
  spam: person('u-spam', 'Shop Tài Liệu Giá Rẻ'),
  khoa: person('u-khoa', 'Lê Đăng Khoa', 'UIT'),
};

const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

function initialPosts(): AdminPost[] {
  const base = { tags: [], authorStatus: 'ACTIVE' as const, community: null, removedAt: null, openReportCount: 0 };
  return [
    { ...base, id: 'p-spam', type: 'GENERAL', title: null, content: 'BÁN ĐỀ THI CUỐI KỲ có đáp án, inbox Zalo để mua!!!', author: MOCK_PEOPLE.spam, likeCount: 0, commentCount: 1, createdAt: daysAgo(1), openReportCount: 2 },
    { ...base, id: 'p-sql', type: 'QUESTION', title: 'Chuẩn hóa 3NF hay BCNF?', content: 'Nhóm mình đang thiết kế CSDL quản lý thư viện…', tags: ['SQL'], author: MOCK_PEOPLE.minh, likeCount: 4, commentCount: 3, createdAt: daysAgo(2) },
    { ...base, id: 'p-react', type: 'GENERAL', title: null, content: 'Checklist review UI cho đồ án React: loading, lỗi, rỗng.', tags: ['React'], author: MOCK_PEOPLE.lan, likeCount: 9, commentCount: 2, createdAt: daysAgo(3) },
    { ...base, id: 'p-old', type: 'FIND_TEAMMATE', title: null, content: 'Tuyển cộng tác viên online, đóng phí 200k kích hoạt.', author: MOCK_PEOPLE.spam, likeCount: 0, commentCount: 0, createdAt: daysAgo(6), removedAt: daysAgo(5) },
  ];
}

function report(
  id: string,
  targetType: ReportTargetType,
  targetId: string,
  reason: ReportReason,
  reporter: UserSummary,
  label: string,
  author: UserSummary | null,
  createdAt: string,
): AdminReport {
  return {
    id,
    targetType,
    targetId,
    reason,
    description: '',
    status: 'PENDING',
    action: null,
    resolutionNote: null,
    reporter,
    handledBy: null,
    handledAt: null,
    createdAt,
    target: { exists: true, removed: false, label, excerpt: label, author, link: targetType === 'POST' ? `/posts/${targetId}` : null },
    openReportsOnTarget: 0,
    allowedActions: actionsFor(targetType),
  };
}

export function actionsFor(type: ReportTargetType): ModerationAction[] {
  if (type === 'USER') return ['NONE', 'REMOVE_CONTENT', 'BAN_USER'];
  if (type === 'SPACE') return ['NONE', 'CLOSE_SPACE'];
  return ['NONE', 'REMOVE_CONTENT', 'BAN_USER'];
}

function initialReports(): AdminReport[] {
  return [
    report('r-1', 'POST', 'p-spam', 'SPAM', MOCK_PEOPLE.minh, 'BÁN ĐỀ THI CUỐI KỲ có đáp án', MOCK_PEOPLE.spam, daysAgo(1)),
    report('r-2', 'POST', 'p-spam', 'SCAM', MOCK_PEOPLE.lan, 'BÁN ĐỀ THI CUỐI KỲ có đáp án', MOCK_PEOPLE.spam, daysAgo(0.5)),
    report('r-3', 'USER', 'u-spam', 'SPAM', MOCK_PEOPLE.khoa, 'Shop Tài Liệu Giá Rẻ', MOCK_PEOPLE.spam, daysAgo(2)),
    { ...report('r-4', 'COMMENT', 'c-1', 'HARASSMENT', MOCK_PEOPLE.lan, 'Bình luận ở bài “Chuẩn hóa 3NF hay BCNF?”', MOCK_PEOPLE.khoa, daysAgo(4)), status: 'REJECTED', handledBy: MOCK_PEOPLE.admin, handledAt: daysAgo(3), resolutionNote: 'Không vi phạm.' },
  ];
}

function initialCommunities(): AdminCommunity[] {
  const base = { visibility: 'PUBLIC' as const, university: null, subjectCode: null, description: '', createdBy: MOCK_PEOPLE.admin, owner: MOCK_PEOPLE.admin };
  return [
    { ...base, id: 'cm-ctf', name: 'Sinh viên HCMUS', type: 'UNIVERSITY', visibility: 'SCHOOL_ONLY', status: 'PENDING_APPROVAL', university: { id: 'hcmus', name: 'ĐH Khoa học Tự nhiên' }, memberCount: 1, postCount: 0, createdBy: MOCK_PEOPLE.khoa, owner: MOCK_PEOPLE.khoa, createdAt: daysAgo(1) },
    { ...base, id: 'cm-web', name: 'Web Development Việt Nam', type: 'INTEREST', status: 'ACTIVE', memberCount: 42, postCount: 18, createdAt: daysAgo(20) },
    { ...base, id: 'cm-db', name: 'Cơ sở dữ liệu – HCMUTE', type: 'SUBJECT', status: 'ACTIVE', subjectCode: 'IT204', university: { id: 'hcmute', name: 'HCMUTE' }, memberCount: 25, postCount: 9, createdAt: daysAgo(25) },
    { ...base, id: 'cm-old', name: 'CLB Guitar 2023', type: 'INTEREST', status: 'ARCHIVED', memberCount: 6, postCount: 2, createdAt: daysAgo(300) },
  ];
}

let state = { reports: initialReports(), posts: initialPosts(), communities: initialCommunities() };

export const mockModeration = {
  get reports() {
    return state.reports;
  },
  get posts() {
    return state.posts;
  },
  get communities() {
    return state.communities;
  },
  /** Đưa về dữ liệu ban đầu (test gọi trong beforeEach). */
  reset() {
    state = { reports: initialReports(), posts: initialPosts(), communities: initialCommunities() };
  },
  isOpen(r: AdminReport) {
    return r.status === 'PENDING' || r.status === 'REVIEWED';
  },
  /** Số báo cáo mở của một đối tượng. */
  openOn(type: ReportTargetType, id: string) {
    return state.reports.filter((r) => r.targetType === type && r.targetId === id && mockModeration.isOpen(r)).length;
  },
};
