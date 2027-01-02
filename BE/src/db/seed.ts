import { randomUUID } from 'node:crypto';
import {
  CommunityType,
  CommunityVisibility,
  GroupRole,
  LearningMode,
  PostType,
  Role,
  Semester,
  SkillLevel,
  UserStatus,
} from '@prisma/client';
import { prisma } from './client.js';
import { hashPassword } from '../utils/hash.js';
import { nameKey } from '../utils/slug.js';
import { reindexMissing } from '../services/search-index.js';
import { JoinRequestService } from '../services/membership.service.js';
import { flushEvents } from '../services/events.js';
import { seedPassword, seedPasswordLabel } from './seed-password.js';
import { seedSchoolDomains, verifySeedUsers } from './seed-school.js';

const UNIVERSITIES = [
  { id: 'hcmute', name: 'ĐH Sư phạm Kỹ thuật TP.HCM (HCMUTE)' },
  { id: 'uit', name: 'ĐH Công nghệ Thông tin – ĐHQG-HCM (UIT)' },
  { id: 'hcmut', name: 'ĐH Bách khoa – ĐHQG-HCM (HCMUT)' },
  { id: 'hcmus', name: 'ĐH Khoa học Tự nhiên – ĐHQG-HCM (HCMUS)' },
  { id: 'ueh', name: 'ĐH Kinh tế TP.HCM (UEH)' },
  { id: 'ussh', name: 'ĐH Khoa học Xã hội và Nhân văn – ĐHQG-HCM (USSH)' },
];

const IT_MAJORS = [
  { id: 'se', name: 'Kỹ thuật phần mềm' },
  { id: 'cs', name: 'Khoa học máy tính' },
  { id: 'is', name: 'Hệ thống thông tin' },
  { id: 'ai', name: 'Trí tuệ nhân tạo' },
  { id: 'ns', name: 'An toàn thông tin' },
];

const UEH_MAJORS = [
  { id: 'ba', name: 'Quản trị kinh doanh' },
  { id: 'mkt', name: 'Marketing' },
  { id: 'fin', name: 'Tài chính – Ngân hàng' },
];

const USSH_MAJORS = [
  { id: 'bc', name: 'Báo chí' },
  { id: 'tl', name: 'Tâm lý học' },
  { id: 'nna', name: 'Ngôn ngữ Anh' },
  { id: 'qhqt', name: 'Quan hệ quốc tế' },
];

export async function seed() {
  console.log('--- Bắt đầu Seeding Dữ liệu Study Hub ---');

  // 1. Seed Universities
  for (const uni of UNIVERSITIES) {
    await prisma.university.upsert({
      where: { id: uni.id },
      update: { name: uni.name },
      create: uni,
    });
  }
  await seedSchoolDomains();
  console.log('✓ Seed danh sách trường đại học thành công (kèm tên miền email trường)');

  // 2. Seed Majors
  for (const uni of ['hcmute', 'uit', 'hcmut', 'hcmus']) {
    for (const m of IT_MAJORS) {
      const majorId = `${uni}_${m.id}`;
      await prisma.major.upsert({
        where: { id: majorId },
        update: { name: m.name },
        create: {
          id: majorId,
          name: m.name,
          universityId: uni,
        },
      });
    }
  }

  for (const [uni, majors] of [['ueh', UEH_MAJORS], ['ussh', USSH_MAJORS]] as const) {
    for (const m of majors) {
      const majorId = `${uni}_${m.id}`;
      await prisma.major.upsert({
        where: { id: majorId },
        update: { name: m.name },
        create: {
          id: majorId,
          name: m.name,
          universityId: uni,
        },
      });
    }
  }
  console.log('✓ Seed danh sách ngành học thành công');

  // 3. Seed Admin & Demo Users
  const defaultPasswordHash = await hashPassword(seedPassword());

  // Admin user
  const admin = await prisma.user.upsert({
    where: { email: 'admin@studyhub.vn' },
    update: {},
    create: {
      email: 'admin@studyhub.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'Quản trị viên Hệ thống',
      role: Role.ADMIN,
      status: UserStatus.ACTIVE,
      universityId: 'hcmute',
      profileCompleted: true,
      profile: {
        create: {
          bio: 'Hệ thống quản trị UniSpace / Study Hub',
          majorId: 'hcmute_se',
          cohort: 'Staff',
        },
      },
    },
  });
  console.log(`✓ Seed tài khoản Admin (${admin.email} / ${seedPasswordLabel()})`);

  // Demo Student user
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@studyhub.vn' },
    update: {},
    create: {
      email: 'demo@studyhub.vn',
      passwordHash: defaultPasswordHash,
      fullName: 'Sinh viên Demo',
      studentId: '21110034',
      role: Role.USER,
      status: UserStatus.ACTIVE,
      universityId: 'hcmute',
      profileCompleted: true,
      profile: {
        create: {
          bio: 'Sinh viên năm 3 ngành Kỹ thuật phần mềm. Thích làm web với React và TypeScript.',
          majorId: 'hcmute_se',
          cohort: 'K21',
          skills: [
            { name: 'React', level: 'ADVANCED' },
            { name: 'TypeScript', level: 'INTERMEDIATE' },
            { name: 'Node.js', level: 'INTERMEDIATE' },
            { name: 'PostgreSQL', level: 'BEGINNER' },
          ],
          interests: ['Web Development', 'UI/UX', 'Cloud'],
          githubUrl: 'https://github.com/studyhub-demo',
          portfolioUrl: 'https://studyhub-demo.dev',
        },
      },
    },
  });
  console.log(`✓ Seed tài khoản Demo (${demoUser.email} / ${seedPasswordLabel()})`);

  const subjectIds = await seedSubjects();
  console.log('✓ Seed môn học theo ngành');

  // Có môn học để tài khoản này thấy cả gợi ý nhóm học, không chỉ dự án (F16)
  await linkSubjects(demoUser.id, 'hcmute', ['IT204', 'SE347'], subjectIds);

  const demoUsers = await seedScenarioUsers(defaultPasswordHash, subjectIds);
  console.log(`✓ Seed tài khoản kịch bản demo (${DEMO_USERS.map((u) => u.email).join(', ')} / ${seedPasswordLabel()})`);

  const verified = await verifySeedUsers();
  console.log(`✓ Đánh dấu ${verified} tài khoản mẫu đã xác minh trường`);

  await seedCommunities(admin.id, [demoUser.id, ...demoUsers]);
  console.log('✓ Seed cộng đồng mẫu');

  await seedPosts(subjectIds);
  console.log('✓ Seed bài viết và bình luận mẫu');

  await seedGroup();
  console.log('✓ Seed nhóm mẫu Expense Tracker (Minh + Khoa) và tin nhắn');

  await reindexMissing(true);
  console.log('✓ Dựng chỉ mục tìm kiếm');

  console.log('--- Hoàn tất Seeding ---');
}

// ---------- Môn học ----------

const IT_SUBJECTS = [
  { code: 'IT204', name: 'Cơ sở dữ liệu', credits: 3 },
  { code: 'SE302', name: 'Lập trình Web nâng cao', credits: 3 },
  { code: 'DSA201', name: 'Cấu trúc dữ liệu & Giải thuật', credits: 4 },
  { code: 'SE402', name: 'Công nghệ phần mềm nâng cao', credits: 3 },
  { code: 'OS203', name: 'Hệ điều hành', credits: 3 },
  { code: 'NT106', name: 'Mạng máy tính', credits: 3 },
  { code: 'OOP101', name: 'Lập trình hướng đối tượng', credits: 4 },
  { code: 'MA201', name: 'Xác suất thống kê', credits: 3 },
  { code: 'AI301', name: 'Trí tuệ nhân tạo', credits: 3 },
  { code: 'SE347', name: 'Công nghệ Web và ứng dụng', credits: 3 },
];

const BUSINESS_SUBJECTS = [
  { code: 'MKT201', name: 'Marketing căn bản', credits: 3 },
  { code: 'ECO101', name: 'Kinh tế vi mô', credits: 3 },
  { code: 'FIN202', name: 'Tài chính doanh nghiệp', credits: 3 },
  { code: 'MGT101', name: 'Quản trị học', credits: 3 },
];

/** Mã môn là mã mẫu, không phải mã thật của trường. */
const HUMANITIES_SUBJECTS = [
  { code: 'NVX101', name: 'Dẫn luận ngôn ngữ học', credits: 3 },
  { code: 'NVX102', name: 'Tâm lý học đại cương', credits: 3 },
  { code: 'NVX103', name: 'Xã hội học đại cương', credits: 3 },
  { code: 'NVX104', name: 'Phương pháp nghiên cứu khoa học', credits: 3 },
  { code: 'NVX201', name: 'Nhập môn báo chí', credits: 3 },
  { code: 'NVX202', name: 'Lịch sử quan hệ quốc tế', credits: 3 },
];

/** Mỗi trường một bộ môn; mọi ngành của trường dùng chung danh sách mẫu. Trả về id môn theo `${trường}:${mã}`. */
async function seedSubjects(): Promise<Map<string, string>> {
  const ids = new Map<string, string>();
  const plans = [
    ...['hcmute', 'uit', 'hcmut', 'hcmus'].map((uni) => ({ uni, subjects: IT_SUBJECTS, majors: IT_MAJORS })),
    { uni: 'ueh', subjects: BUSINESS_SUBJECTS, majors: UEH_MAJORS },
    { uni: 'ussh', subjects: HUMANITIES_SUBJECTS, majors: USSH_MAJORS },
  ];
  for (const { uni, subjects, majors } of plans) {
    for (const s of subjects) {
      const key = nameKey(s.name);
      const subject = await prisma.subject.upsert({
        where: { universityId_nameKey: { universityId: uni, nameKey: key } },
        update: { code: s.code, name: s.name, credits: s.credits },
        create: { universityId: uni, code: s.code, name: s.name, nameKey: key, credits: s.credits },
      });
      ids.set(`${uni}:${s.code}`, subject.id);
      for (const m of majors) {
        await prisma.majorSubject.upsert({
          where: { majorId_subjectId: { majorId: `${uni}_${m.id}`, subjectId: subject.id } },
          update: {},
          create: { majorId: `${uni}_${m.id}`, subjectId: subject.id },
        });
      }
    }
  }
  return ids;
}

// ---------- Tài khoản cho kịch bản demo A, B (PRD mục 43) ----------

const DEMO_USERS = [
  {
    email: 'minh@studyhub.vn',
    fullName: 'Trần Quang Minh',
    studentId: '21110101',
    universityId: 'hcmute',
    majorId: 'hcmute_se',
    cohort: 'K21',
    bio: 'Backend Node.js. Đang tìm frontend React cho project Expense Tracker.',
    skills: [
      { name: 'Node.js', level: 'ADVANCED' },
      { name: 'PostgreSQL', level: 'INTERMEDIATE' },
      { name: 'Docker', level: 'BEGINNER' },
    ],
    interests: ['Backend', 'Cloud'],
    subjects: ['IT204', 'SE347', 'SE402'],
  },
  {
    email: 'lan@studyhub.vn',
    fullName: 'Nguyễn Thị Lan',
    studentId: '21110202',
    universityId: 'hcmute',
    majorId: 'hcmute_se',
    cohort: 'K21',
    bio: 'Frontend React, thích làm UI. Muốn tham gia project thực tế.',
    skills: [
      { name: 'React', level: 'INTERMEDIATE' },
      { name: 'TypeScript', level: 'INTERMEDIATE' },
      { name: 'Figma', level: 'BEGINNER' },
    ],
    interests: ['Web Development', 'UI/UX'],
    subjects: ['IT204', 'SE302', 'SE347'],
  },
  {
    email: 'khoa@studyhub.vn',
    fullName: 'Lê Đăng Khoa',
    studentId: '22520303',
    universityId: 'uit',
    majorId: 'uit_cs',
    cohort: 'K22',
    bio: 'Sinh viên UIT, quan tâm AI và thuật toán.',
    skills: [
      { name: 'Python', level: 'ADVANCED' },
      { name: 'PyTorch', level: 'INTERMEDIATE' },
    ],
    interests: ['AI', 'Competitive Programming'],
    subjects: ['AI301', 'DSA201'],
  },
];

async function linkSubjects(userId: string, universityId: string, codes: string[], subjectIds: Map<string, string>) {
  for (const code of codes) {
    const subjectId = subjectIds.get(`${universityId}:${code}`);
    if (!subjectId) continue;
    await prisma.userSubject.upsert({
      where: { userId_subjectId: { userId, subjectId } },
      update: {},
      create: { userId, subjectId },
    });
  }
}

async function seedScenarioUsers(passwordHash: string, subjectIds: Map<string, string>): Promise<string[]> {
  const ids: string[] = [];
  for (const u of DEMO_USERS) {
    const profile = {
      majorId: u.majorId,
      cohort: u.cohort,
      bio: u.bio,
      skills: u.skills,
      interests: u.interests,
    };
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        email: u.email,
        passwordHash,
        fullName: u.fullName,
        studentId: u.studentId,
        universityId: u.universityId,
        profileCompleted: true,
        profile: { create: profile },
      },
    });
    await linkSubjects(user.id, u.universityId, u.subjects, subjectIds);
    ids.push(user.id);
  }
  return ids;
}

// ---------- Cộng đồng mẫu ----------

const COMMUNITIES = [
  {
    name: 'Sinh viên HCMUTE',
    type: CommunityType.UNIVERSITY,
    visibility: CommunityVisibility.SCHOOL_ONLY,
    universityId: 'hcmute',
    description: 'Cộng đồng chung của sinh viên ĐH Sư phạm Kỹ thuật TP.HCM.',
  },
  {
    name: 'Cơ sở dữ liệu – HCMUTE',
    type: CommunityType.SUBJECT,
    visibility: CommunityVisibility.PUBLIC,
    universityId: 'hcmute',
    subjectCode: 'IT204',
    description: 'Hỏi đáp, chia sẻ tài liệu và tìm nhóm học môn Cơ sở dữ liệu.',
  },
  {
    name: 'Lập trình Web nâng cao – HCMUTE',
    type: CommunityType.SUBJECT,
    visibility: CommunityVisibility.PUBLIC,
    universityId: 'hcmute',
    subjectCode: 'SE302',
    description: 'React, Node.js và đồ án môn Lập trình Web nâng cao.',
  },
  {
    name: 'Sinh viên UEH',
    type: CommunityType.UNIVERSITY,
    visibility: CommunityVisibility.SCHOOL_ONLY,
    universityId: 'ueh',
    description: 'Cộng đồng chung của sinh viên ĐH Kinh tế TP.HCM.',
  },
  {
    name: 'Sinh viên UIT',
    type: CommunityType.UNIVERSITY,
    visibility: CommunityVisibility.SCHOOL_ONLY,
    universityId: 'uit',
    description: 'Cộng đồng chung của sinh viên ĐH Công nghệ Thông tin.',
  },
  {
    name: 'Sinh viên USSH',
    type: CommunityType.UNIVERSITY,
    visibility: CommunityVisibility.SCHOOL_ONLY,
    universityId: 'ussh',
    description: 'Cộng đồng chung của sinh viên ĐH Khoa học Xã hội và Nhân văn.',
  },
  {
    name: 'Web Development Việt Nam',
    type: CommunityType.INTEREST,
    visibility: CommunityVisibility.PUBLIC,
    description: 'Frontend, backend, DevOps: chia sẻ kinh nghiệm làm web.',
  },
  {
    name: 'CLB Nghiên cứu AI',
    type: CommunityType.INTEREST,
    visibility: CommunityVisibility.PRIVATE,
    description: 'Đọc paper và làm project AI. Cần duyệt trước khi tham gia.',
  },
];

/** Admin là chủ mọi cộng đồng mẫu; các tài khoản demo tham gia những cộng đồng hợp với trường của họ. */
async function seedCommunities(adminId: string, memberIds: string[]) {
  const members = await prisma.user.findMany({ where: { id: { in: memberIds } }, select: { id: true, universityId: true } });
  for (const c of COMMUNITIES) {
    // Giống slugFor trong community.service.ts: cùng loại + trường + tên là trùng
    const slug = `${c.type}:${c.universityId ?? ''}:${nameKey(c.name)}`;
    const community = await prisma.community.upsert({
      where: { slug },
      update: {},
      create: {
        ...c,
        slug,
        createdById: adminId,
        members: { create: { userId: adminId, role: GroupRole.OWNER } },
        channels: { create: { name: 'general', isDefault: true, createdById: adminId } },
      },
    });
    if (c.visibility === CommunityVisibility.PRIVATE) continue;
    for (const m of members) {
      if (c.universityId && c.universityId !== m.universityId) continue;
      if (c.type === CommunityType.INTEREST && m.universityId !== 'hcmute') continue;
      await prisma.communityMember.upsert({
        where: { communityId_userId: { communityId: community.id, userId: m.id } },
        update: {},
        create: { communityId: community.id, userId: m.id },
      });
    }
  }
}

// ---------- Bài viết mẫu (F04) ----------

interface SeedComment {
  by: string;
  content: string;
  replies?: { by: string; content: string }[];
}

const POSTS: {
  by: string;
  type: PostType;
  title?: string;
  content: string;
  tags: string[];
  community?: string;
  likedBy?: string[];
  comments?: SeedComment[];
  /** F05: bài tuyển / tìm project. */
  recruitment?: SeedRecruitment;
  seeking?: { skills: { name: string; level?: string }[]; desiredRole: string; availableTime: string | null };
}[] = [
  // PRD mục 15 — kịch bản A
  {
    by: 'minh@studyhub.vn',
    type: PostType.FIND_TEAMMATE,
    content:
      'Nhóm mình đang làm Expense Tracker: web quản lý chi tiêu cho sinh viên, có biểu đồ theo tháng và cảnh báo vượt ngân sách. Backend .NET đã xong phần đăng nhập, cần thêm 1 bạn Frontend React và 1 bạn Backend để kịp demo cuối kỳ.',
    tags: ['React', '.NET', 'PostgreSQL'],
    likedBy: ['lan@studyhub.vn'],
    recruitment: {
      project: {
        projectName: 'Expense Tracker',
        techStack: ['React', '.NET', 'PostgreSQL'],
        roles: [
          { role: 'Frontend', count: 1 },
          { role: 'Backend', count: 1 },
        ],
        levels: ['BEGINNER', 'INTERMEDIATE'],
        duration: '2 tháng',
      },
    },
  },
  // PRD mục 17 — kịch bản B
  {
    by: 'lan@studyhub.vn',
    type: PostType.FIND_STUDY_GROUP,
    content: 'Tìm nhóm ôn giữa kỳ môn Cơ sở dữ liệu lớp DB01: làm lại bài tập chuẩn hóa và truy vấn SQL, mỗi buổi khoảng 1 tiếng rưỡi.',
    tags: ['IT204', 'SQL'],
    community: 'Cơ sở dữ liệu – HCMUTE',
    recruitment: {
      studyGroup: {
        universityId: 'hcmute',
        majorId: 'hcmute_se',
        subjectCode: 'IT204',
        academicYear: '2026-2027',
        semester: 'HK1',
        teacher: 'Nguyễn Văn A',
        classCode: 'DB01',
        goal: 'Ôn giữa kỳ',
        schedule: 'T3 / T5 — 20:00',
        learningMode: 'ONLINE',
        maxMembers: 4,
      },
    },
  },
  // PRD mục 16
  {
    by: 'khoa@studyhub.vn',
    type: PostType.FIND_PROJECT,
    content: 'Mình đang tìm project AI hoặc web để tham gia, mạnh phần xử lý dữ liệu và huấn luyện mô hình. Có thể làm cả backend Python.',
    tags: ['Python', 'AI'],
    seeking: {
      skills: [
        { name: 'Python', level: 'ADVANCED' },
        { name: 'PyTorch', level: 'INTERMEDIATE' },
        { name: 'FastAPI' },
      ],
      desiredRole: 'Backend / AI',
      availableTime: '10 giờ/tuần',
    },
  },
  {
    by: 'minh@studyhub.vn',
    type: PostType.QUESTION,
    title: 'Chuẩn hóa 3NF hay BCNF cho đồ án CSDL?',
    content:
      'Nhóm mình đang thiết kế CSDL quản lý thư viện. Thầy yêu cầu tối thiểu 3NF, nhưng có bảng Mượn–Trả nếu lên BCNF thì phải tách thêm 2 bảng.\nCác bạn thường dừng ở 3NF hay cố lên BCNF? Có ảnh hưởng điểm không?',
    tags: ['IT204', 'SQL', 'PostgreSQL'],
    community: 'Cơ sở dữ liệu – HCMUTE',
    likedBy: ['lan@studyhub.vn'],
    comments: [
      {
        by: 'lan@studyhub.vn',
        content: 'Nhóm mình năm trước dừng ở 3NF, chỉ cần giải thích rõ phụ thuộc hàm trong báo cáo là được điểm tối đa.',
        replies: [{ by: 'minh@studyhub.vn', content: 'Cảm ơn Lan, vậy mình giữ 3NF và viết kỹ phần phụ thuộc hàm.' }],
      },
    ],
  },
  {
    by: 'lan@studyhub.vn',
    type: PostType.GENERAL,
    content:
      'Chia sẻ checklist mình dùng khi review UI cho đồ án React: kiểm tra trạng thái loading / lỗi / rỗng, focus bàn phím, và chế độ tối. Bạn nào cần file Figma mẫu thì bình luận nhé!',
    tags: ['React', 'UI/UX', 'SE302'],
    community: 'Lập trình Web nâng cao – HCMUTE',
    likedBy: ['minh@studyhub.vn', 'demo@studyhub.vn'],
    comments: [{ by: 'demo@studyhub.vn', content: 'Cho mình xin file Figma với, cảm ơn bạn!' }],
  },
  {
    by: 'khoa@studyhub.vn',
    type: PostType.GENERAL,
    content:
      'Tổng hợp tài liệu tự học PyTorch cho người mới: bắt đầu từ tensor, autograd rồi tới huấn luyện CNN trên CIFAR-10. Ai học cùng thì mình lập nhóm ôn mỗi tối thứ 5.',
    tags: ['Python', 'PyTorch', 'AI'],
  },
  {
    by: 'demo@studyhub.vn',
    type: PostType.QUESTION,
    content: 'Mọi người dùng gì để quản lý task cho đồ án nhóm 4 người? Trello, Notion hay GitHub Projects thì tiện hơn?',
    tags: ['TeamWork'],
  },
];

interface SeedRecruitment {
  project?: {
    projectName: string;
    techStack: string[];
    roles: { role: string; count: number }[];
    levels: SkillLevel[];
    duration: string;
  };
  studyGroup?: {
    universityId: string;
    majorId: string;
    subjectCode: string;
    academicYear: string;
    semester: Semester;
    teacher: string;
    classCode: string;
    goal: string;
    schedule: string;
    learningMode: LearningMode;
    maxMembers: number;
  };
}

/** Bài mẫu chỉ tạo một lần: đã có bài cùng tác giả và nội dung thì bỏ qua. */
async function seedPosts(subjectIds: Map<string, string>) {
  const users = await prisma.user.findMany({ select: { id: true, email: true } });
  const idOf = (email: string) => {
    const id = users.find((u) => u.email === email)?.id;
    if (!id) throw new Error(`Seed: thiếu tài khoản ${email}`);
    return id;
  };
  for (const p of POSTS) {
    const authorId = idOf(p.by);
    if (await prisma.post.findFirst({ where: { authorId, content: p.content } })) continue;
    const community = p.community ? await prisma.community.findFirst({ where: { name: p.community } }) : null;
    const post = await prisma.post.create({
      data: {
        authorId,
        type: p.type,
        title: p.title ?? null,
        content: p.content,
        tags: p.tags,
        tagKeys: p.tags.map((t) => t.toLowerCase()),
        communityId: community?.id ?? null,
        likes: { create: (p.likedBy ?? []).map((email) => ({ userId: idOf(email) })) },
        ...(p.seeking && { seeking: { create: p.seeking } }),
      },
    });
    const project = p.recruitment?.project;
    const sg = p.recruitment?.studyGroup;
    if (project) {
      const maxMembers = project.roles.reduce((sum, r) => sum + r.count, 0);
      await prisma.recruitment.create({
        data: { postId: post.id, ownerId: authorId, kind: 'PROJECT', maxMembers, project: { create: project } },
      });
    } else if (sg) {
      const { subjectCode, maxMembers, ...detail } = sg;
      const subjectId = subjectIds.get(`${sg.universityId}:${subjectCode}`);
      if (!subjectId) throw new Error(`Seed: thiếu môn ${subjectCode}`);
      await prisma.recruitment.create({
        data: { postId: post.id, ownerId: authorId, kind: 'STUDY_GROUP', maxMembers, studyGroup: { create: { ...detail, subjectId } } },
      });
    }
    for (const c of p.comments ?? []) {
      const root = await prisma.comment.create({ data: { postId: post.id, authorId: idOf(c.by), content: c.content } });
      for (const r of c.replies ?? []) {
        await prisma.comment.create({ data: { postId: post.id, authorId: idOf(r.by), parentId: root.id, content: r.content } });
      }
    }
  }
}

if (process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js')) {
  seed()
    .catch((e) => {
      console.error(e);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

// ---------- Nhóm mẫu (F07, F09) ----------

const GROUP_MESSAGES: { by: string; content: string }[] = [
  { by: 'minh@studyhub.vn', content: 'Chào Khoa, mình tạo nhóm rồi nha. Tuần này chốt **ERD** và luồng đăng nhập trước.' },
  { by: 'khoa@studyhub.vn', content: 'Ok anh. Em làm phần API `POST /expenses` với validate trước, tối nay đẩy lên nhánh `feature/expenses`.' },
  { by: 'minh@studyhub.vn', content: 'Ngon. Còn 1 slot Frontend, ai biết React thì mình nhận thêm.' },
];

/** Minh nhận Khoa vào Expense Tracker qua đúng luồng F07 (tạo Space + #general), rồi thêm vài tin nhắn. Chạy lại thì bỏ qua. */
async function seedGroup() {
  const [minh, khoa] = await Promise.all(
    ['minh@studyhub.vn', 'khoa@studyhub.vn'].map((email) => prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } })),
  );
  const recruitment = await prisma.recruitment.findFirst({
    where: { ownerId: minh.id, project: { projectName: 'Expense Tracker' }, post: { deletedAt: null } },
    include: { space: true },
  });
  if (!recruitment || recruitment.space) return;

  const request = await prisma.joinRequest.upsert({
    where: { recruitmentId_userId: { recruitmentId: recruitment.id, userId: khoa.id } },
    update: { status: 'PENDING' },
    create: { recruitmentId: recruitment.id, userId: khoa.id, message: 'Em làm backend Node.js được 1 năm, muốn vào nhóm ạ.' },
  });
  const { spaceId } = await JoinRequestService.accept(request.id, { userId: minh.id, role: 'USER' });
  await flushEvents(); // thông báo "được nhận vào nhóm" cho Khoa
  const channel = await prisma.channel.findFirstOrThrow({ where: { spaceId, isDefault: true } });
  const ids: Record<string, string> = { 'minh@studyhub.vn': minh.id, 'khoa@studyhub.vn': khoa.id };
  for (const m of GROUP_MESSAGES) {
    await prisma.message.create({ data: { channelId: channel.id, authorId: ids[m.by]!, clientId: randomUUID(), content: m.content } });
  }
}
