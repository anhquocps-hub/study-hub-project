// Dữ liệu mẫu bổ sung: thêm người dùng, cộng đồng, bài viết, nhóm, chat và báo cáo để giao diện có nhiều nội dung.
// Chạy sau `npm run db:seed` (cần trường, ngành, môn học và tài khoản admin). Chạy lại nhiều lần không tạo trùng.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import {
  CommunityStatus,
  CommunityType,
  CommunityVisibility,
  GroupRole,
  LearningMode,
  MembershipStatus,
  PostType,
  ReportReason,
  ReportStatus,
  ReportTargetType,
  Semester,
  SkillLevel,
  UserStatus,
} from '@prisma/client';
import { prisma } from './client.js';
import { hashPassword } from '../utils/hash.js';
import { nameKey } from '../utils/slug.js';
import { reindexMissing } from '../services/search-index.js';
import { InvitationService, JoinRequestService } from '../services/membership.service.js';
import { flushEvents } from '../services/events.js';
import { seedPassword, seedPasswordLabel } from './seed-password.js';
import { verifySeedUsers } from './seed-school.js';

// ---------- Ngẫu nhiên có hạt giống: chạy lại ra đúng dữ liệu cũ ----------

let state = 347;
function rand() {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
const pick = <T>(list: readonly T[]): T => list[Math.floor(rand() * list.length)]!;
function sample<T>(list: readonly T[], n: number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy.slice(0, Math.max(0, n));
}

const NOW = Date.now();
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Mốc thời gian trong 30 ngày qua, đã làm tròn để chạy lại vẫn so khớp được. */
const daysAgo = (d: number, h = 0) => new Date(Math.floor((NOW - d * DAY - h * HOUR) / HOUR) * HOUR);

// ---------- Người dùng ----------

type Persona = 'fe' | 'be' | 'fullstack' | 'ai' | 'data' | 'mobile' | 'devops' | 'security' | 'uiux' | 'biz';

const PERSONAS: Record<
  Persona,
  { skills: string[]; interests: string[]; subjects: string[]; bio: string; major: string; role: string }
> = {
  fe: {
    skills: ['React', 'TypeScript', 'Tailwind CSS', 'Next.js'],
    interests: ['Web Development', 'UI/UX'],
    subjects: ['SE302', 'SE347', 'OOP101'],
    bio: 'Frontend React, thích làm giao diện mượt và dễ dùng.',
    major: 'se',
    role: 'Frontend',
  },
  be: {
    skills: ['Node.js', 'Express', 'PostgreSQL', 'Redis'],
    interests: ['Backend', 'Cloud'],
    subjects: ['IT204', 'SE347', 'NT106'],
    bio: 'Backend Node.js, quan tâm thiết kế API và tối ưu truy vấn.',
    major: 'se',
    role: 'Backend',
  },
  fullstack: {
    skills: ['React', 'Node.js', 'MongoDB', 'Docker'],
    interests: ['Web Development', 'Startup'],
    subjects: ['SE302', 'SE402', 'IT204'],
    bio: 'Fullstack, đã làm vài project freelance. Muốn tìm nhóm làm đồ án nghiêm túc.',
    major: 'se',
    role: 'Fullstack',
  },
  ai: {
    skills: ['Python', 'PyTorch', 'TensorFlow', 'OpenCV'],
    interests: ['AI', 'Computer Vision'],
    subjects: ['AI301', 'MA201', 'DSA201'],
    bio: 'Đang nghiên cứu thị giác máy tính, đọc paper mỗi tuần.',
    major: 'ai',
    role: 'AI',
  },
  data: {
    skills: ['Python', 'SQL', 'Pandas', 'Power BI'],
    interests: ['Data Science', 'AI'],
    subjects: ['IT204', 'MA201', 'AI301'],
    bio: 'Thích phân tích dữ liệu và làm dashboard.',
    major: 'is',
    role: 'Data',
  },
  mobile: {
    skills: ['Flutter', 'Dart', 'Kotlin', 'Firebase'],
    interests: ['Mobile', 'UI/UX'],
    subjects: ['OOP101', 'SE402', 'SE347'],
    bio: 'Làm app mobile bằng Flutter, đã có 1 app trên CH Play.',
    major: 'se',
    role: 'Mobile',
  },
  devops: {
    skills: ['Docker', 'Kubernetes', 'Linux', 'GitHub Actions'],
    interests: ['Cloud', 'DevOps'],
    subjects: ['OS203', 'NT106', 'SE402'],
    bio: 'Mê tự động hóa: CI/CD, container, giám sát hệ thống.',
    major: 'cs',
    role: 'DevOps',
  },
  security: {
    skills: ['Linux', 'Python', 'Burp Suite', 'Wireshark'],
    interests: ['Security', 'CTF'],
    subjects: ['NT106', 'OS203', 'DSA201'],
    bio: 'Chơi CTF mảng web và pwn, đang ôn chứng chỉ bảo mật.',
    major: 'ns',
    role: 'Security',
  },
  uiux: {
    skills: ['Figma', 'Adobe XD', 'HTML/CSS', 'User Research'],
    interests: ['UI/UX', 'Web Development'],
    subjects: ['SE302', 'SE347', 'SE402'],
    bio: 'UI/UX designer, thích phỏng vấn người dùng trước khi vẽ.',
    major: 'is',
    role: 'UI/UX',
  },
  biz: {
    skills: ['Excel', 'Marketing', 'Canva', 'Thuyết trình'],
    interests: ['Startup', 'Marketing'],
    subjects: ['MKT201', 'ECO101', 'MGT101'],
    bio: 'Sinh viên kinh tế, muốn tham gia nhóm khởi nghiệp làm phần kinh doanh.',
    major: 'ba',
    role: 'Business',
  },
};

const LEVELS: SkillLevel[] = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED'];

/** [email, họ tên, trường, persona, khóa]. Hai người cuối bị khóa, hai người trước đó chưa xong hồ sơ. */
const USERS: [string, string, string, Persona, string][] = [
  ['an.nguyen', 'Nguyễn Văn An', 'hcmute', 'fe', 'K22'],
  ['binh.tran', 'Trần Thanh Bình', 'hcmute', 'be', 'K21'],
  ['chi.le', 'Lê Minh Chi', 'hcmute', 'uiux', 'K23'],
  ['duc.pham', 'Phạm Anh Đức', 'hcmute', 'fullstack', 'K21'],
  ['giang.vo', 'Võ Hương Giang', 'hcmute', 'data', 'K22'],
  ['hieu.dang', 'Đặng Trung Hiếu', 'hcmute', 'devops', 'K20'],
  ['huong.bui', 'Bùi Thu Hương', 'uit', 'ai', 'K21'],
  ['khanh.do', 'Đỗ Quốc Khánh', 'uit', 'security', 'K22'],
  ['linh.hoang', 'Hoàng Mỹ Linh', 'uit', 'fe', 'K23'],
  ['long.ngo', 'Ngô Thành Long', 'uit', 'be', 'K21'],
  ['mai.duong', 'Dương Ngọc Mai', 'uit', 'mobile', 'K22'],
  ['nam.ly', 'Lý Hoài Nam', 'hcmut', 'devops', 'K21'],
  ['ngoc.truong', 'Trương Bảo Ngọc', 'hcmut', 'ai', 'K22'],
  ['phong.huynh', 'Huỳnh Gia Phong', 'hcmut', 'fullstack', 'K20'],
  ['quynh.phan', 'Phan Như Quỳnh', 'hcmut', 'uiux', 'K23'],
  ['son.vu', 'Vũ Hồng Sơn', 'hcmus', 'data', 'K21'],
  ['tam.dinh', 'Đinh Minh Tâm', 'hcmus', 'mobile', 'K22'],
  ['thao.ha', 'Hà Phương Thảo', 'hcmus', 'fe', 'K22'],
  ['tuan.mac', 'Mạc Anh Tuấn', 'hcmus', 'security', 'K21'],
  ['uyen.lam', 'Lâm Tú Uyên', 'ueh', 'biz', 'K47'],
  ['viet.chau', 'Châu Quốc Việt', 'ueh', 'biz', 'K46'],
  ['yen.to', 'Tô Hải Yến', 'hcmute', 'be', 'K24'],
  ['kiet.tang', 'Tăng Tuấn Kiệt', 'uit', 'fe', 'K24'],
  ['spam.shop', 'Shop Tài Liệu Giá Rẻ', 'hcmute', 'biz', 'K23'],
  ['fake.recruiter', 'Tuyển Dụng Online', 'uit', 'biz', 'K22'],
];
const INCOMPLETE = new Set(['yen.to', 'kiet.tang']);
const BANNED = new Set(['spam.shop', 'fake.recruiter']);

interface SeedUser {
  id: string;
  key: string;
  fullName: string;
  universityId: string;
  majorId: string;
  persona: Persona;
  active: boolean;
}

async function seedUsers(subjectIds: Map<string, string>): Promise<SeedUser[]> {
  const passwordHash = await hashPassword(seedPassword());
  const result: SeedUser[] = [];
  for (const [i, [key, fullName, universityId, persona, cohort]] of USERS.entries()) {
    const p = PERSONAS[persona];
    // Trường IT không có ngành kinh tế: persona kinh tế ở đó tính là Hệ thống thông tin.
    const majorId =
      universityId === 'ueh' ? (i % 2 ? 'ueh_mkt' : 'ueh_ba') : `${universityId}_${persona === 'biz' ? 'is' : p.major}`;
    const complete = !INCOMPLETE.has(key);
    const user = await prisma.user.upsert({
      where: { email: `${key}@studyhub.vn` },
      update: {},
      create: {
        email: `${key}@studyhub.vn`,
        passwordHash,
        fullName,
        studentId: `${cohort.replace(/\D/g, '').slice(-2)}${universityId === 'uit' ? '52' : '11'}${String(1000 + i * 37).slice(-4)}`,
        universityId,
        status: BANNED.has(key) ? UserStatus.BANNED : UserStatus.ACTIVE,
        profileCompleted: complete,
        ...(complete && {
          profile: {
            create: {
              majorId,
              cohort,
              bio: p.bio,
              skills: p.skills.map((name, j) => ({ name, level: LEVELS[(i + j) % 3]! })),
              interests: p.interests,
              githubUrl: i % 3 === 0 ? `https://github.com/${key.replace('.', '-')}` : null,
            },
          },
        }),
      },
    });
    if (complete) {
      for (const code of p.subjects) {
        const subjectId = subjectIds.get(`${universityId}:${code}`);
        if (!subjectId) continue;
        await prisma.userSubject.upsert({
          where: { userId_subjectId: { userId: user.id, subjectId } },
          update: {},
          create: { userId: user.id, subjectId },
        });
      }
    }
    result.push({ id: user.id, key, fullName, universityId, majorId, persona, active: complete && !BANNED.has(key) });
  }
  return result;
}

// ---------- Cộng đồng ----------

const COMMUNITIES: {
  name: string;
  type: CommunityType;
  visibility: CommunityVisibility;
  universityId?: string;
  subjectCode?: string;
  description: string;
  /** Persona nào tham gia; trống thì theo trường. */
  personas?: Persona[];
  status?: CommunityStatus;
  owner?: string;
}[] = [
  {
    name: 'Sinh viên HCMUT',
    type: CommunityType.UNIVERSITY,
    visibility: CommunityVisibility.SCHOOL_ONLY,
    universityId: 'hcmut',
    description: 'Cộng đồng chung của sinh viên ĐH Bách khoa.',
  },
  {
    name: 'Sinh viên HCMUS',
    type: CommunityType.UNIVERSITY,
    visibility: CommunityVisibility.SCHOOL_ONLY,
    universityId: 'hcmus',
    description: 'Cộng đồng chung của sinh viên ĐH Khoa học Tự nhiên.',
  },
  {
    name: 'Cấu trúc dữ liệu & Giải thuật – UIT',
    type: CommunityType.SUBJECT,
    visibility: CommunityVisibility.PUBLIC,
    universityId: 'uit',
    subjectCode: 'DSA201',
    description: 'Luyện đề, chữa bài tập và chia sẻ mẹo thi môn CTDL & GT.',
  },
  {
    name: 'Hệ điều hành – HCMUT',
    type: CommunityType.SUBJECT,
    visibility: CommunityVisibility.PUBLIC,
    universityId: 'hcmut',
    subjectCode: 'OS203',
    description: 'Lập lịch CPU, đồng bộ hóa, quản lý bộ nhớ: hỏi gì cũng được.',
  },
  {
    name: 'Mobile Dev Việt Nam',
    type: CommunityType.INTEREST,
    visibility: CommunityVisibility.PUBLIC,
    description: 'Flutter, React Native, Kotlin, Swift: chia sẻ kinh nghiệm làm app.',
    personas: ['mobile', 'fe', 'uiux', 'fullstack'],
  },
  {
    name: 'Khởi nghiệp sinh viên',
    type: CommunityType.INTEREST,
    visibility: CommunityVisibility.PUBLIC,
    description: 'Tìm co-founder, góp ý ý tưởng và chia sẻ kinh nghiệm gọi vốn.',
    personas: ['biz', 'fullstack', 'uiux', 'be'],
  },
  {
    name: 'CTF & An toàn thông tin',
    type: CommunityType.INTEREST,
    visibility: CommunityVisibility.PUBLIC,
    description: 'Lập đội chơi CTF, chia sẻ write-up và tài liệu bảo mật.',
    personas: ['security', 'devops'],
    status: CommunityStatus.PENDING_APPROVAL,
    owner: 'khanh.do',
  },
];

/** Cộng đồng có sẵn từ seed chính mà người dùng mới tham gia thêm. */
const EXISTING_JOINS: { name: string; personas?: Persona[]; universityId?: string; pending?: boolean }[] = [
  { name: 'Sinh viên HCMUTE', universityId: 'hcmute' },
  { name: 'Sinh viên UIT', universityId: 'uit' },
  { name: 'Cơ sở dữ liệu – HCMUTE', universityId: 'hcmute' },
  { name: 'Lập trình Web nâng cao – HCMUTE', universityId: 'hcmute', personas: ['fe', 'fullstack', 'uiux', 'be'] },
  { name: 'Web Development Việt Nam', personas: ['fe', 'be', 'fullstack', 'uiux'] },
  { name: 'CLB Nghiên cứu AI', personas: ['ai', 'data'], pending: true },
];

async function joinCommunity(communityId: string, userId: string, status: MembershipStatus = MembershipStatus.ACTIVE) {
  await prisma.communityMember.upsert({
    where: { communityId_userId: { communityId, userId } },
    update: {},
    create: { communityId, userId, status, joinedAt: daysAgo(int(20, 40)) },
  });
}

async function seedCommunities(adminId: string, users: SeedUser[]) {
  const active = users.filter((u) => u.active);
  for (const c of COMMUNITIES) {
    const { personas, owner, ...data } = c;
    const ownerId = owner ? users.find((u) => u.key === owner)!.id : adminId;
    const slug = `${c.type}:${c.universityId ?? ''}:${nameKey(c.name)}`;
    const community = await prisma.community.upsert({
      where: { slug },
      update: {},
      create: {
        ...data,
        slug,
        createdById: ownerId,
        createdAt: daysAgo(35),
        members: { create: { userId: ownerId, role: GroupRole.OWNER } },
        channels: { create: { name: 'general', isDefault: true, createdById: ownerId } },
      },
    });
    const members = active.filter((u) =>
      personas ? personas.includes(u.persona) : !c.universityId || c.universityId === u.universityId,
    );
    for (const [i, m] of members.entries()) {
      if (m.id === ownerId) continue;
      await joinCommunity(community.id, m.id);
      if (i === 1) {
        await prisma.communityMember.update({
          where: { communityId_userId: { communityId: community.id, userId: m.id } },
          data: { role: GroupRole.MODERATOR },
        });
      }
    }
  }
  for (const j of EXISTING_JOINS) {
    const community = await prisma.community.findFirst({ where: { name: j.name } });
    if (!community) continue;
    const members = active.filter(
      (u) => (!j.universityId || j.universityId === u.universityId) && (!j.personas || j.personas.includes(u.persona)),
    );
    // CLB riêng tư: vài người đã được duyệt, số còn lại đang chờ.
    for (const [i, m] of members.entries()) {
      await joinCommunity(community.id, m.id, j.pending && i % 2 ? MembershipStatus.PENDING : MembershipStatus.ACTIVE);
    }
  }
}

// ---------- Bài viết ----------

const QUESTIONS: { title: string; content: string; subject: string; tags: string[] }[] = [
  { title: 'Index B-tree hay Hash cho cột email?', content: 'Bảng users có khoảng 1 triệu dòng, chỉ tra theo email bằng điều kiện =. Có nên dùng Hash index thay vì B-tree mặc định không?', subject: 'IT204', tags: ['SQL', 'PostgreSQL'] },
  { title: 'Phân biệt LEFT JOIN và NOT EXISTS khi lọc bản ghi thiếu', content: 'Hai cách đều ra cùng kết quả nhưng thầy bảo NOT EXISTS tốt hơn. Có ai giải thích được kế hoạch thực thi khác nhau thế nào không?', subject: 'IT204', tags: ['SQL'] },
  { title: 'Deadlock trong bài tập Transaction', content: 'Hai transaction cùng update 2 dòng theo thứ tự ngược nhau thì bị deadlock. Ngoài cách sắp thứ tự khóa thì còn cách nào khác không mọi người?', subject: 'IT204', tags: ['SQL', 'Transaction'] },
  { title: 'useEffect chạy 2 lần trong dev', content: 'Mình gọi API trong useEffect mà Network thấy gọi 2 lần. Có phải do StrictMode không, lên production có bị không?', subject: 'SE302', tags: ['React'] },
  { title: 'Nên lưu JWT ở localStorage hay cookie?', content: 'Đồ án yêu cầu đăng nhập có refresh token. Lưu ở localStorage thì sợ XSS, còn cookie thì phải xử lý CSRF. Nhóm các bạn chọn cách nào?', subject: 'SE347', tags: ['JWT', 'Security'] },
  { title: 'Redux hay Zustand cho đồ án vừa?', content: 'App khoảng 15 màn hình, state chủ yếu là user và giỏ hàng. Dùng Redux Toolkit có bị nặng quá không?', subject: 'SE302', tags: ['React', 'State Management'] },
  { title: 'Độ phức tạp của Dijkstra dùng heap', content: 'Sách ghi O((V + E) log V) nhưng có chỗ ghi O(E log V). Hai cái này khác nhau khi nào vậy?', subject: 'DSA201', tags: ['Algorithm', 'Graph'] },
  { title: 'Quy hoạch động bài cái túi bị TLE', content: 'Bài knapsack N = 100, W = 10^9 mà mình làm bảng theo W nên quá thời gian. Có hướng nào đổi chiều DP không?', subject: 'DSA201', tags: ['Algorithm', 'DP'] },
  { title: 'Semaphore và Mutex khác nhau ở đâu?', content: 'Đề thi năm ngoái hỏi bài producer–consumer, mình dùng mutex thì thầy trừ điểm. Khi nào bắt buộc phải dùng semaphore?', subject: 'OS203', tags: ['OS', 'Concurrency'] },
  { title: 'Tính số page fault với thuật toán LRU', content: 'Chuỗi tham chiếu 7 0 1 2 0 3 0 4 với 3 khung trang, mình ra 6 nhưng đáp án ghi 7. Ai kiểm tra giúp mình với.', subject: 'OS203', tags: ['OS'] },
  { title: 'Subnet /26 chia được bao nhiêu host?', content: 'Bài tập chia mạng 192.168.10.0/24 thành 4 subnet. Mỗi subnet /26 có 62 host dùng được đúng không, hay phải trừ thêm gateway?', subject: 'NT106', tags: ['Networking'] },
  { title: 'Overfitting dù đã dùng Dropout', content: 'Model CNN train acc 98% mà val chỉ 70%. Mình đã thêm Dropout 0.5 và augmentation. Còn nên thử gì nữa?', subject: 'AI301', tags: ['AI', 'Deep Learning'] },
  { title: 'Khi nào dùng phân phối Poisson thay cho nhị thức?', content: 'Đề cho n = 1000, p = 0.002. Thầy bảo xấp xỉ Poisson, nhưng điều kiện chính xác để được xấp xỉ là gì vậy?', subject: 'MA201', tags: ['Xác suất'] },
  { title: 'Interface và abstract class trong Java', content: 'Java 8 trở đi interface có default method rồi thì abstract class còn dùng làm gì? Đồ án OOP của mình nên chọn cái nào cho lớp Shape?', subject: 'OOP101', tags: ['Java', 'OOP'] },
  { title: 'Viết test cho đồ án có cần mock database?', content: 'Thầy yêu cầu có unit test. Nhóm mình dùng Prisma, mock thì phức tạp mà dùng DB thật thì chạy CI chậm. Các bạn làm thế nào?', subject: 'SE402', tags: ['Testing', 'CI/CD'] },
  { title: 'Phân tích SWOT cho dự án app học nhóm', content: 'Bài tập môn Quản trị học yêu cầu SWOT cho một startup. Nhóm mình chọn app học nhóm, điểm yếu nên viết thế nào cho thuyết phục?', subject: 'MGT101', tags: ['Startup', 'Business'] },
  { title: 'Tính độ co giãn của cầu theo giá', content: 'Giá tăng từ 10 lên 12 nghìn, lượng cầu giảm từ 100 xuống 80. Dùng công thức trung điểm thì ra bao nhiêu vậy mọi người?', subject: 'ECO101', tags: ['Kinh tế vi mô'] },
];

const GENERAL: { content: string; tags: string[]; community?: string }[] = [
  { content: 'Chia sẻ bộ đề thi CSDL 3 năm gần nhất mình tổng hợp được, có lời giải chi tiết phần chuẩn hóa. Ai cần thì bình luận email nhé.', tags: ['IT204', 'Tài liệu'], community: 'Cơ sở dữ liệu – HCMUTE' },
  { content: 'Vừa deploy xong đồ án lên Render và Neon miễn phí. Lưu ý free tier sẽ ngủ sau 15 phút không dùng, demo trước thầy nhớ mở trước vài phút.', tags: ['Deploy', 'Node.js'], community: 'Web Development Việt Nam' },
  { content: 'Mẹo nhỏ: bật "Preserve log" trong DevTools khi debug luồng đăng nhập có redirect, không thì log bị xóa mất sau mỗi lần chuyển trang.', tags: ['Web Development', 'Debug'], community: 'Web Development Việt Nam' },
  { content: 'Tổng hợp 20 bài LeetCode hay ra trong đề phỏng vấn intern: two pointers, sliding window, BFS trên lưới. Mỗi tối mình giải 2 bài, ai muốn luyện cùng thì vào nhé.', tags: ['Algorithm', 'Interview'], community: 'Cấu trúc dữ liệu & Giải thuật – UIT' },
  { content: 'Mình vừa đậu intern Backend ở một công ty fintech. Chia sẻ lại quá trình: 1 vòng test online, 1 vòng system design nhỏ và 1 vòng văn hóa. Hỏi gì mình trả lời.', tags: ['Interview', 'Career'] },
  { content: 'Review khóa Flutter miễn phí trên YouTube của anh Tuấn: dễ hiểu, nhưng phần state management hơi cũ, nên học thêm Riverpod.', tags: ['Flutter', 'Mobile'], community: 'Mobile Dev Việt Nam' },
  { content: 'Mô phỏng thuật toán lập lịch Round Robin bằng web nhỏ mình tự viết, kéo thả process và xem Gantt chart. Link GitHub trong bình luận.', tags: ['OS', 'Visualization'], community: 'Hệ điều hành – HCMUT' },
  { content: 'Ai đang làm đồ án có dùng bản đồ thì tham khảo Leaflet + OpenStreetMap nhé, miễn phí và nhẹ hơn Google Maps nhiều.', tags: ['Web Development', 'Map'] },
  { content: 'Note lại cách đặt tên nhánh Git cho nhóm: feature/<tên>, fix/<tên>, mỗi PR phải có 1 người review. Áp dụng 2 tuần thấy đỡ conflict hẳn.', tags: ['Git', 'TeamWork'] },
  { content: 'Workshop "Viết CV IT cho sinh viên năm 3" tối thứ 6 tuần này, online qua Google Meet. Có anh chị HR công ty phần mềm sửa CV trực tiếp.', tags: ['Career', 'Event'], community: 'Sinh viên HCMUTE' },
  { content: 'Thư viện cơ sở 2 mở cửa tới 22h trong mùa thi, phòng tự học tầng 3 có ổ điện ở mọi bàn. Đi sớm mới có chỗ nha.', tags: ['Campus'], community: 'Sinh viên HCMUT' },
  { content: 'Tổng hợp dataset tiếng Việt cho NLP: VLSP, UIT-VSFC, PhoNER. Mình để link và mô tả ngắn từng bộ trong bình luận.', tags: ['AI', 'NLP', 'Dataset'] },
  { content: 'Nhóm mình vừa thắng giải nhì cuộc thi khởi nghiệp của trường với ý tưởng app chia sẻ đồ dùng ký túc xá. Cảm ơn mọi người đã góp ý tuần trước!', tags: ['Startup'], community: 'Khởi nghiệp sinh viên' },
  { content: 'Write-up bài web khó nhất giải CTF tuần rồi: SSTI trong Jinja2, bypass filter bằng attr(). Ai cần mình gửi file PDF.', tags: ['Security', 'CTF'] },
  { content: 'Dashboard Power BI phân tích điểm thi THPT các tỉnh mình làm cho môn học, chia sẻ cho ai cần tham khảo cách dựng mô hình sao.', tags: ['Data Science', 'Power BI'] },
  { content: 'Lịch thi cuối kỳ HK1 đã có trên cổng sinh viên. Môn Mạng máy tính thi trắc nghiệm trên máy, nhớ mang thẻ sinh viên.', tags: ['Campus', 'NT106'], community: 'Sinh viên UIT' },
  { content: 'Figma vừa cập nhật Dev Mode cho tài khoản education, ai dùng email trường thì đăng ký được miễn phí 2 năm.', tags: ['Figma', 'UI/UX'] },
  { content: 'Chia sẻ template báo cáo đồ án chuẩn format của khoa: mục lục tự động, đánh số hình bảng, trích dẫn IEEE. Đỡ mất cả buổi căn lề.', tags: ['Tài liệu', 'TeamWork'] },
  { content: 'Docker Compose cho đồ án: 1 service Postgres, 1 BE, 1 FE, có healthcheck để BE chờ DB sẵn sàng. Mình để file mẫu ở bình luận.', tags: ['Docker', 'DevOps'] },
  { content: 'Ai ở HCMUS muốn lập nhóm chạy bộ sáng thứ 7 ở công viên Gia Định không? Học nhiều quá cũng phải vận động chút.', tags: ['Campus'], community: 'Sinh viên HCMUS' },
];

const PROJECTS: { name: string; content: string; tech: string[]; roles: { role: string; count: number }[]; duration: string }[] = [
  { name: 'Campus Market', content: 'Làm web mua bán đồ cũ trong trường: đăng tin, chat với người bán, đánh giá uy tín. Cần thêm người để làm đồ án môn Web.', tech: ['React', 'Node.js', 'MongoDB'], roles: [{ role: 'Frontend', count: 1 }, { role: 'Backend', count: 1 }], duration: '3 tháng' },
  { name: 'Smart Attendance', content: 'Điểm danh bằng nhận diện khuôn mặt cho lớp học. Phần model đã có baseline, cần người làm app mobile và API.', tech: ['Python', 'FastAPI', 'Flutter'], roles: [{ role: 'Mobile', count: 1 }, { role: 'Backend', count: 1 }], duration: '4 tháng' },
  { name: 'Dorm Share', content: 'App chia sẻ đồ dùng trong ký túc xá, đã qua vòng ý tưởng cuộc thi khởi nghiệp. Cần thêm UI/UX và một bạn làm kinh doanh.', tech: ['Flutter', 'Firebase'], roles: [{ role: 'UI/UX', count: 1 }, { role: 'Business', count: 1 }], duration: '6 tháng' },
  { name: 'Code Arena', content: 'Hệ thống chấm bài lập trình online cho CLB, chạy code trong container. Cần người hiểu Docker và bảo mật sandbox.', tech: ['Go', 'Docker', 'React'], roles: [{ role: 'DevOps', count: 1 }, { role: 'Security', count: 1 }, { role: 'Frontend', count: 1 }], duration: '3 tháng' },
  { name: 'Lib Finder', content: 'Web tra cứu và đặt mượn sách thư viện trường, có gợi ý sách theo môn đang học. Đồ án môn Công nghệ phần mềm.', tech: ['Next.js', 'PostgreSQL'], roles: [{ role: 'Fullstack', count: 2 }], duration: '2 tháng' },
  { name: 'Green Route', content: 'Bản đồ trạm sạc xe điện và tuyến đường ít khói bụi ở TP.HCM, dùng dữ liệu mở. Cần người làm data và frontend bản đồ.', tech: ['React', 'Leaflet', 'Python'], roles: [{ role: 'Data', count: 1 }, { role: 'Frontend', count: 1 }], duration: '3 tháng' },
  { name: 'Vietnamese OCR', content: 'Nghiên cứu OCR chữ viết tay tiếng Việt cho đề tài NCKH sinh viên. Cần bạn mạnh deep learning, có GPU càng tốt.', tech: ['PyTorch', 'OpenCV'], roles: [{ role: 'AI', count: 2 }], duration: '5 tháng' },
  { name: 'Shift Planner', content: 'Phần mềm xếp ca cho quán cà phê sinh viên làm thêm, có tính lương tự động. Đã có khách dùng thử.', tech: ['React', '.NET', 'SQL Server'], roles: [{ role: 'Backend', count: 1 }, { role: 'Frontend', count: 1 }], duration: '2 tháng' },
  { name: 'Quiz Battle', content: 'Game đố vui realtime cho lớp học, giáo viên tạo câu hỏi, học sinh vào phòng bằng mã. Cần người làm socket và giao diện.', tech: ['Socket.IO', 'React', 'Redis'], roles: [{ role: 'Backend', count: 1 }, { role: 'Frontend', count: 1 }, { role: 'UI/UX', count: 1 }], duration: '2 tháng' },
];

const STUDY_GROUPS: { subject: string; uni: string; teacher: string; classCode: string; goal: string; schedule: string; mode: LearningMode; max: number; content: string }[] = [
  { subject: 'DSA201', uni: 'uit', teacher: 'Trần Minh Quân', classCode: 'DSA201.P12', goal: 'Ôn cuối kỳ', schedule: 'T2 / T4 — 19:30', mode: 'ONLINE', max: 5, content: 'Lập nhóm giải lại bộ bài tập đồ thị và quy hoạch động trước thi cuối kỳ. Mỗi người chuẩn bị 2 bài, buổi học chữa chéo.' },
  { subject: 'OS203', uni: 'hcmut', teacher: 'Lê Thị Hoa', classCode: 'OS203.L03', goal: 'Làm bài tập lớn', schedule: 'T7 — 14:00', mode: 'OFFLINE', max: 3, content: 'Tìm bạn cùng làm bài tập lớn mô phỏng bộ lập lịch CPU, học ở thư viện cơ sở 2 chiều thứ 7.' },
  { subject: 'AI301', uni: 'uit', teacher: 'Phạm Văn Hùng', classCode: 'AI301.O21', goal: 'Đọc paper', schedule: 'CN — 20:00', mode: 'ONLINE', max: 4, content: 'Nhóm đọc paper hàng tuần cho môn Trí tuệ nhân tạo, mỗi tuần 1 người trình bày 1 paper, mở đầu bằng ResNet.' },
  { subject: 'NT106', uni: 'hcmus', teacher: 'Đỗ Thanh Bình', classCode: 'NT106.21', goal: 'Ôn giữa kỳ', schedule: 'T3 / T6 — 18:00', mode: 'HYBRID', max: 4, content: 'Ôn chia subnet và định tuyến cho giữa kỳ Mạng máy tính, có buổi lab Packet Tracer ở phòng máy.' },
  { subject: 'MA201', uni: 'hcmute', teacher: 'Nguyễn Thị Thu', classCode: 'MA201.05', goal: 'Ôn cuối kỳ', schedule: 'T5 — 20:00', mode: 'ONLINE', max: 6, content: 'Giải đề Xác suất thống kê các năm, tập trung phần ước lượng và kiểm định giả thuyết.' },
  { subject: 'MKT201', uni: 'ueh', teacher: 'Hoàng Gia Bảo', classCode: 'MKT201.K47', goal: 'Làm tiểu luận', schedule: 'T4 — 17:30', mode: 'OFFLINE', max: 4, content: 'Tìm nhóm làm tiểu luận Marketing căn bản về chiến dịch của một thương hiệu đồ uống Việt.' },
];

const SEEKING_INTRO = [
  'Mình đang tìm project để tham gia trong học kỳ này.',
  'Muốn tham gia một project thật để có thêm kinh nghiệm cho CV.',
  'Rảnh buổi tối, đang tìm nhóm làm sản phẩm nghiêm túc.',
  'Tìm nhóm làm đồ án hoặc project ngoài giờ, ưu tiên nhóm có mentor.',
];

const COMMENTS = [
  'Cảm ơn bạn đã chia sẻ, rất hữu ích!',
  'Mình cũng đang thắc mắc cái này, hóng câu trả lời.',
  'Lưu lại để đọc sau.',
  'Bạn có thể giải thích kỹ hơn phần cuối không?',
  'Mình làm cách này rồi, chạy ổn nha.',
  'Có tài liệu tiếng Anh nào nói kỹ hơn không bạn?',
  'Trường mình cũng học y chang, đề năm ngoái có ra phần này.',
  'Ý tưởng hay đó, chúc nhóm bạn thành công!',
  'Bạn đọc thêm tài liệu chính thức phần này, có ví dụ rất rõ.',
  'Thầy mình bảo cách thứ hai mới đúng, bạn kiểm tra lại thử.',
  'Mình inbox bạn rồi nhé.',
  'Cho mình xin link với ạ.',
  'Bài viết chất lượng quá, cảm ơn bạn.',
  'Mình nghĩ còn phụ thuộc vào dữ liệu thực tế, không có đáp án tuyệt đối.',
  'Đã thử, kết quả nhanh hơn khoảng 30%.',
  'Có ai lập nhóm ôn phần này không, cho mình tham gia với.',
  'Phần này hồi trước mình cũng bị sai y vậy 😅',
  'Hay quá, share cho cả lớp luôn.',
  'Bạn dùng phiên bản nào vậy? Bản mới đổi API rồi.',
  'Theo mình nên viết test trước rồi mới tối ưu.',
];

const REPLIES = [
  'Cảm ơn bạn nha!',
  'Đúng rồi, mình cũng nghĩ vậy.',
  'Mình gửi qua tin nhắn rồi đó.',
  'Ok để mình thử lại rồi báo bạn.',
  'Chuẩn luôn 👍',
  'Bạn nói rõ hơn được không?',
];

const MESSAGES = [
  'Chào cả nhóm, mình là thành viên mới 👋',
  'Tuần này mình họp online tối thứ 4 lúc 20h nhé.',
  'Mình đã tạo repo, mọi người gửi username GitHub để mình add.',
  'Mình nhận phần giao diện trang chủ và đăng nhập.',
  'API đăng ký chạy được rồi, mọi người pull về test thử.',
  'Có ai rảnh review PR #3 giúp mình không?',
  'Deadline nộp báo cáo giữa kỳ là thứ 6 tuần sau nha.',
  'Mình bị lỗi CORS khi gọi API từ FE, ai gặp chưa?',
  'Thêm origin vào cấu hình CORS ở BE là được đó.',
  'Ok fix được rồi, cảm ơn nhé!',
  'Mình up file thiết kế lên Figma rồi, link ở kênh tài liệu.',
  'Màu chủ đạo mình chọn xanh dương nhé, ai có ý kiến không?',
  'Đẹp đó, duyệt!',
  'Tối nay mình bận, mai mình làm bù phần của mình.',
  'Không sao, cứ từ từ.',
  'Mình viết xong test cho phần đăng nhập, coverage khoảng 80%.',
  'Buổi sau mình demo cho thầy xem bản nháp nhé.',
  'Ai giữ slide thuyết trình vậy?',
  'Mình làm slide, mọi người gửi mình ảnh chụp màn hình phần của mình.',
  'Server dev đang chạy ở link mình gửi trong kênh general.',
  'DB bị lỗi migration, mình reset lại rồi nha.',
  'Mình thêm phần phân trang cho danh sách rồi.',
  'Có cần làm dark mode không mọi người?',
  'Để sau, ưu tiên tính năng chính trước.',
  'Mình merge nhánh feature/search vào dev rồi.',
  'Tuần sau thi giữa kỳ, tạm nghỉ họp 1 tuần nhé.',
  'Good job cả nhóm 🎉',
  'Mình đặt phòng học nhóm ở thư viện chiều thứ 7 rồi.',
  'Nhớ mang laptop và sạc nha.',
  'Tài liệu tham khảo mình gom vào Google Drive chung rồi.',
];

const JOIN_MESSAGES = [
  'Mình rất muốn tham gia, đã làm vài project tương tự.',
  'Cho mình vào nhóm với, mình rảnh các buổi tối.',
  'Mình hợp vai trò này, có thể bắt đầu ngay tuần sau.',
  'Mình mới học nhưng chăm, mong nhóm cho cơ hội.',
  '',
];

interface PostSpec {
  author: SeedUser;
  type: PostType;
  title?: string;
  content: string;
  tags: string[];
  community?: string;
  createdAt: Date;
  hot?: boolean;
  mentions?: SeedUser[];
  project?: (typeof PROJECTS)[number];
  studyGroup?: (typeof STUDY_GROUPS)[number];
  seeking?: { skills: { name: string; level: SkillLevel }[]; desiredRole: string; availableTime: string };
  /** Kết thúc tuyển sau khi nhận người. */
  close?: boolean;
}

function planPosts(users: SeedUser[]): PostSpec[] {
  const active = users.filter((u) => u.active);
  const it = active.filter((u) => u.persona !== 'biz');
  const byPersona = (personas: Persona[]) => active.filter((u) => personas.includes(u.persona));
  const specs: PostSpec[] = [];

  // Mỗi câu hỏi được hỏi ở các trường khác nhau, kèm mã môn tương ứng.
  for (const [i, q] of QUESTIONS.entries()) {
    const askers = sample(
      active.filter((u) => PERSONAS[u.persona].subjects.includes(q.subject) || q.subject.startsWith('MA')),
      i % 3 === 0 ? 2 : 1,
    );
    for (const [k, author] of (askers.length ? askers : [pick(it)]).entries()) {
      specs.push({
        author,
        type: PostType.QUESTION,
        title: q.title,
        content: k ? `${q.content}\nLớp mình ở ${author.universityId.toUpperCase()} cũng đang học phần này.` : q.content,
        tags: [q.subject, ...q.tags],
        community:
          q.subject === 'IT204' && author.universityId === 'hcmute'
            ? 'Cơ sở dữ liệu – HCMUTE'
            : q.subject === 'DSA201' && author.universityId === 'uit'
              ? 'Cấu trúc dữ liệu & Giải thuật – UIT'
              : q.subject === 'OS203' && author.universityId === 'hcmut'
                ? 'Hệ điều hành – HCMUT'
                : undefined,
        createdAt: daysAgo(int(0, 29), int(0, 23)),
        hot: i === 4 || i === 11,
      });
    }
  }

  for (const [i, g] of GENERAL.entries()) {
    const author = pick(g.tags.includes('Startup') ? byPersona(['biz', 'fullstack']) : it);
    const mentions = i % 4 === 0 ? sample(active.filter((u) => u.id !== author.id), int(1, 2)) : [];
    specs.push({
      author,
      type: PostType.GENERAL,
      content: mentions.length ? `${g.content} Nhờ @${mentions.map((m) => m.fullName).join(' và @')} xem giúp nhé.` : g.content,
      tags: g.tags,
      community: g.community,
      createdAt: daysAgo(int(0, 29), int(0, 23)),
      hot: i === 1 || i === 4,
      mentions,
    });
  }

  for (const [i, p] of PROJECTS.entries()) {
    const owner = pick(byPersona(['fullstack', 'be', 'fe', 'ai', 'biz', 'devops']));
    specs.push({
      author: owner,
      type: PostType.FIND_TEAMMATE,
      content: p.content,
      tags: p.tech,
      createdAt: daysAgo(int(3, 25), int(0, 23)),
      project: p,
      close: i === 7,
    });
  }

  for (const [i, sg] of STUDY_GROUPS.entries()) {
    const local = active.filter((u) => u.universityId === sg.uni);
    const owner = pick(local.length ? local : active);
    specs.push({
      author: owner,
      type: PostType.FIND_STUDY_GROUP,
      content: sg.content,
      tags: [sg.subject, sg.goal],
      community:
        sg.subject === 'DSA201' ? 'Cấu trúc dữ liệu & Giải thuật – UIT' : sg.subject === 'OS203' ? 'Hệ điều hành – HCMUT' : undefined,
      createdAt: daysAgo(int(2, 20), int(0, 23)),
      studyGroup: sg,
      close: i === 5,
    });
  }

  for (const [i, author] of sample(active, 10).entries()) {
    const p = PERSONAS[author.persona];
    specs.push({
      author,
      type: PostType.FIND_PROJECT,
      content: `${SEEKING_INTRO[i % SEEKING_INTRO.length]} Mạnh về ${p.skills.slice(0, 2).join(' và ')}, muốn nhận vai trò ${p.role}.`,
      tags: p.skills.slice(0, 3),
      createdAt: daysAgo(int(0, 28), int(0, 23)),
      seeking: {
        skills: p.skills.slice(0, 3).map((name, j) => ({ name, level: LEVELS[(i + j + 1) % 3]! })),
        desiredRole: p.role,
        availableTime: `${pick([6, 8, 10, 12, 15])} giờ/tuần`,
      },
    });
  }
  return specs;
}

// ---------- Ghi bài viết, bình luận, like ----------

async function seedPosts(specs: PostSpec[], users: SeedUser[], subjectIds: Map<string, string>) {
  const active = users.filter((u) => u.active);
  const communities = new Map((await prisma.community.findMany({ select: { id: true, name: true } })).map((c) => [c.name, c.id]));
  const created: { spec: PostSpec; postId: string; recruitmentId?: string }[] = [];
  let comments = 0;

  for (const spec of specs) {
    if (await prisma.post.findFirst({ where: { authorId: spec.author.id, content: spec.content } })) continue;
    const likers = sample(
      active.filter((u) => u.id !== spec.author.id),
      spec.hot ? int(10, 18) : int(0, 7),
    );
    const post = await prisma.post.create({
      data: {
        authorId: spec.author.id,
        type: spec.type,
        title: spec.title ?? null,
        content: spec.content,
        tags: spec.tags,
        tagKeys: spec.tags.map((t) => t.toLowerCase()),
        communityId: (spec.community && communities.get(spec.community)) || null,
        createdAt: spec.createdAt,
        likes: { create: likers.map((u) => ({ userId: u.id, createdAt: new Date(spec.createdAt.getTime() + int(1, 48) * HOUR) })) },
        mentions: { create: (spec.mentions ?? []).map((u, position) => ({ userId: u.id, position })) },
        ...(spec.seeking && { seeking: { create: spec.seeking } }),
      },
    });

    let recruitmentId: string | undefined;
    if (spec.project) {
      const p = spec.project;
      const r = await prisma.recruitment.create({
        data: {
          postId: post.id,
          ownerId: spec.author.id,
          kind: 'PROJECT',
          maxMembers: p.roles.reduce((sum, x) => sum + x.count, 0),
          createdAt: spec.createdAt,
          project: { create: { projectName: p.name, techStack: p.tech, roles: p.roles, levels: ['BEGINNER', 'INTERMEDIATE'], duration: p.duration } },
        },
      });
      recruitmentId = r.id;
    } else if (spec.studyGroup) {
      const sg = spec.studyGroup;
      const subjectId = subjectIds.get(`${sg.uni}:${sg.subject}`);
      if (!subjectId) throw new Error(`Seed: thiếu môn ${sg.subject} ở ${sg.uni}`);
      const r = await prisma.recruitment.create({
        data: {
          postId: post.id,
          ownerId: spec.author.id,
          kind: 'STUDY_GROUP',
          maxMembers: sg.max,
          createdAt: spec.createdAt,
          studyGroup: {
            create: {
              universityId: sg.uni,
              majorId: spec.author.universityId === sg.uni ? spec.author.majorId : null,
              subjectId,
              academicYear: '2026-2027',
              semester: Semester.HK1,
              teacher: sg.teacher,
              classCode: sg.classCode,
              goal: sg.goal,
              schedule: sg.schedule,
              learningMode: sg.mode,
            },
          },
        },
      });
      recruitmentId = r.id;
    }

    // Bình luận: bài hot nhiều bình luận để thử phân trang, bài thường 0 đến 4.
    const count = spec.hot ? int(15, 22) : int(0, 4);
    let at = spec.createdAt.getTime();
    for (let i = 0; i < count; i++) {
      at += int(10, 300) * 60_000;
      const author = pick(active.filter((u) => u.id !== spec.author.id));
      const root = await prisma.comment.create({
        data: { postId: post.id, authorId: author.id, content: pick(COMMENTS), createdAt: new Date(at) },
      });
      comments++;
      if (rand() < 0.35) {
        at += int(5, 120) * 60_000;
        await prisma.comment.create({
          data: { postId: post.id, authorId: spec.author.id, parentId: root.id, content: pick(REPLIES), createdAt: new Date(at) },
        });
        comments++;
      }
    }
    created.push({ spec, postId: post.id, recruitmentId });
  }
  return { created, comments };
}

// ---------- Yêu cầu tham gia, lời mời, Space, chat ----------

async function seedMembership(created: { spec: PostSpec; postId: string; recruitmentId?: string }[], users: SeedUser[]) {
  const active = users.filter((u) => u.active);
  const asActor = (u: SeedUser) => ({ userId: u.id, role: 'USER' as const });
  const stats = { requests: 0, invitations: 0, spaces: 0, messages: 0 };
  const warn = (what: string, e: unknown) => console.warn(`  ! Bỏ qua ${what}: ${e instanceof Error ? e.message : e}`);

  for (const [index, { spec, postId, recruitmentId }] of created.entries()) {
    if (!recruitmentId) continue;
    const owner = spec.author;
    const pool = sample(
      active.filter((u) => u.id !== owner.id && (!spec.studyGroup || u.universityId === spec.studyGroup.uni || rand() < 0.3)),
      6,
    );
    const applicants = pool.slice(0, int(2, 4));
    const invitees = pool.slice(applicants.length, applicants.length + int(1, 2));

    const requestIds: string[] = [];
    for (const u of applicants) {
      try {
        const r = await JoinRequestService.create(postId, asActor(u), pick(JOIN_MESSAGES));
        requestIds.push(r.id);
        stats.requests++;
      } catch (e) {
        warn(`yêu cầu của ${u.fullName}`, e);
      }
    }
    // Nhận 1 đến 2 người đầu, từ chối 1 người, còn lại để chờ duyệt.
    const acceptCount = index % 4 === 3 ? 0 : int(1, 2);
    for (const [i, id] of requestIds.entries()) {
      try {
        if (i < acceptCount) await JoinRequestService.accept(id, asActor(owner));
        else if (i === acceptCount && requestIds.length > acceptCount + 1) await JoinRequestService.reject(id, asActor(owner));
      } catch (e) {
        warn('duyệt yêu cầu', e);
      }
    }
    for (const [i, u] of invitees.entries()) {
      // Nhóm đã đủ người thì không mời được nữa (đúng nghiệp vụ F07).
      const { status } = await prisma.recruitment.findUniqueOrThrow({ where: { id: recruitmentId } });
      if (status !== 'RECRUITING') break;
      try {
        const inv = await InvitationService.create(postId, asActor(owner), {
          inviteeId: u.id,
          message: `Mình thấy bạn mạnh ${PERSONAS[u.persona].skills[0]}, vào nhóm mình nhé!`,
        });
        stats.invitations++;
        if (i === 0 && index % 3 === 0) await InvitationService.accept(inv.id, asActor(u));
        else if (i === 1) await InvitationService.decline(inv.id, asActor(u));
      } catch (e) {
        warn(`lời mời cho ${u.fullName}`, e);
      }
    }
    await flushEvents();
    if (spec.close) await prisma.recruitment.update({ where: { id: recruitmentId }, data: { status: 'CLOSED' } });

    const space = await prisma.space.findUnique({
      where: { recruitmentId },
      include: { members: { where: { status: 'ACTIVE' }, select: { userId: true } }, channels: true },
    });
    if (!space) continue;
    stats.spaces++;
    const extra = await prisma.channel.upsert({
      where: { spaceId_name: { spaceId: space.id, name: 'tai-lieu' } },
      update: {},
      create: { spaceId: space.id, name: 'tai-lieu', position: 1, createdById: owner.id },
    });
    const general = space.channels.find((c) => c.isDefault)!;
    const memberIds = space.members.map((m) => m.userId);
    const total = int(20, 45);
    let at = NOW - total * 3 * HOUR;
    let previous: string | null = null;
    for (let i = 0; i < total; i++) {
      at += int(10, 300) * 60_000;
      const channelId = i % 7 === 6 ? extra.id : general.id;
      const msg: { id: string } = await prisma.message.create({
        data: {
          channelId,
          authorId: pick(memberIds),
          clientId: randomUUID(),
          content: MESSAGES[(i + index) % MESSAGES.length]!,
          replyToId: channelId === general.id && previous && i % 5 === 4 ? previous : null,
          createdAt: new Date(Math.min(at, NOW - 60_000)),
        },
      });
      if (channelId === general.id) previous = msg.id;
      stats.messages++;
    }
  }
  return stats;
}

// ---------- Bài spam và báo cáo vi phạm ----------

const SPAM = [
  { by: 'spam.shop', content: 'BÁN ĐỀ THI CUỐI KỲ TẤT CẢ CÁC MÔN có đáp án 100%, inbox Zalo 09xx để mua giá sinh viên!!!', tags: ['Tài liệu'] },
  { by: 'fake.recruiter', content: 'Tuyển cộng tác viên online làm tại nhà, thu nhập 500k/ngày, chỉ cần đóng phí 200k kích hoạt tài khoản.', tags: ['Career'] },
];

async function seedReports(adminId: string, users: SeedUser[]) {
  const byKey = (key: string) => users.find((u) => u.key === key)!;
  const active = users.filter((u) => u.active);
  const spamPosts: string[] = [];
  for (const s of SPAM) {
    const author = byKey(s.by);
    const existing = await prisma.post.findFirst({ where: { authorId: author.id, content: s.content } });
    const post =
      existing ??
      (await prisma.post.create({
        data: { authorId: author.id, type: PostType.GENERAL, content: s.content, tags: s.tags, tagKeys: s.tags.map((t) => t.toLowerCase()), createdAt: daysAgo(2) },
      }));
    spamPosts.push(post.id);
  }
  const comment = await prisma.comment.findFirst({ where: { content: 'Mình inbox bạn rồi nhé.' }, orderBy: { createdAt: 'asc' } });
  const space = await prisma.space.findFirst({ orderBy: { createdAt: 'desc' } });
  const handled = { handledById: adminId, handledAt: daysAgo(1) };
  // Chọn cố định (không qua rand) để chạy lại vẫn ra đúng người báo cáo, không tạo báo cáo trùng.
  const reporters = active.filter((_, i) => i % 3 === 0);

  const reports: {
    targetType: ReportTargetType;
    targetId?: string;
    reason: ReportReason;
    description: string;
    status: ReportStatus;
    resolutionNote?: string;
    handled?: boolean;
  }[] = [
    { targetType: 'POST', targetId: spamPosts[0], reason: 'SPAM', description: 'Bán đề thi, vi phạm quy chế.', status: 'PENDING' },
    { targetType: 'POST', targetId: spamPosts[0], reason: 'SCAM', description: 'Lừa tiền sinh viên.', status: 'PENDING' },
    { targetType: 'POST', targetId: spamPosts[1], reason: 'SCAM', description: 'Tuyển dụng đòi đóng phí trước.', status: 'PENDING' },
    { targetType: 'USER', targetId: byKey('spam.shop').id, reason: 'SPAM', description: 'Tài khoản chỉ đăng quảng cáo.', status: 'RESOLVED', resolutionNote: 'Đã khóa tài khoản.', handled: true },
    { targetType: 'USER', targetId: byKey('fake.recruiter').id, reason: 'SCAM', description: 'Nhắn tin riêng đòi chuyển khoản.', status: 'RESOLVED', resolutionNote: 'Đã khóa tài khoản và ẩn bài.', handled: true },
    { targetType: 'COMMENT', targetId: comment?.id, reason: 'OTHER', description: 'Bình luận không liên quan.', status: 'REJECTED', resolutionNote: 'Bình luận bình thường, không vi phạm.', handled: true },
    { targetType: 'COMMENT', targetId: comment?.id, reason: 'HARASSMENT', description: 'Nghi spam tin nhắn riêng.', status: 'REVIEWED', handled: true },
    { targetType: 'SPACE', targetId: space?.id, reason: 'INAPPROPRIATE', description: 'Tên nhóm và nội dung chat có lời lẽ không phù hợp.', status: 'PENDING' },
  ];
  let count = 0;
  for (const [i, r] of reports.entries()) {
    if (!r.targetId) continue;
    const reporterId = reporters[i % reporters.length]!.id;
    const exists = await prisma.report.findFirst({ where: { reporterId, targetType: r.targetType, targetId: r.targetId } });
    if (exists) continue;
    await prisma.report.create({
      data: {
        reporterId,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        description: r.description,
        status: r.status,
        resolutionNote: r.resolutionNote ?? null,
        createdAt: daysAgo(int(1, 3)),
        ...(r.handled && handled),
      },
    });
    count++;
  }
  return count;
}

// ---------- Chạy ----------

async function seedExtra() {
  console.log('--- Thêm dữ liệu mẫu bổ sung ---');
  const admin = await prisma.user.findUnique({ where: { email: 'admin@studyhub.vn' } });
  if (!admin) throw new Error('Chưa có dữ liệu gốc. Hãy chạy `npm run db:seed` trước.');
  const subjects = await prisma.subject.findMany({ where: { code: { not: null } }, select: { id: true, universityId: true, code: true } });
  const subjectIds = new Map(subjects.map((s) => [`${s.universityId}:${s.code}`, s.id]));

  const users = await seedUsers(subjectIds);
  console.log(`✓ ${users.length} tài khoản (mật khẩu ${seedPasswordLabel()})`);
  await verifySeedUsers();

  await seedCommunities(admin.id, users);
  console.log(`✓ ${COMMUNITIES.length} cộng đồng mới, thêm thành viên cho cộng đồng có sẵn`);

  const { created, comments } = await seedPosts(planPosts(users), users, subjectIds);
  console.log(`✓ ${created.length} bài viết mới, ${comments} bình luận`);

  const stats = await seedMembership(created, users);
  console.log(
    `✓ ${stats.requests} yêu cầu tham gia, ${stats.invitations} lời mời, ${stats.spaces} Space, ${stats.messages} tin nhắn`,
  );

  const reports = await seedReports(admin.id, users);
  console.log(`✓ ${reports} báo cáo vi phạm`);

  await reindexMissing(true);
  console.log('✓ Dựng lại chỉ mục tìm kiếm');
  console.log('--- Hoàn tất ---');
}

seedExtra()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await flushEvents();
    await prisma.$disconnect();
  });
