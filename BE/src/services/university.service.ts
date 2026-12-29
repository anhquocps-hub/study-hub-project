import type { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import { BadRequestError, ConflictError, NotFoundError } from '../utils/errors.js';
import type { CreateUniversityDto } from '../validations/university.validation.js';
import { slugFor } from './community.service.js';
import { reindexCommunity } from './search-index.js';

/** F14b — Admin quản lý trường, tên miền email và ngành. */

/** BR-F14b-13: đuôi ai cũng đăng ký được thì không chứng minh được là sinh viên của trường. */
const PUBLIC_DOMAINS = new Set([
  'gmail.com', 'googlemail.com', 'outlook.com', 'outlook.com.vn', 'hotmail.com', 'live.com', 'msn.com',
  'yahoo.com', 'yahoo.com.vn', 'ymail.com', 'icloud.com', 'me.com', 'mac.com', 'aol.com',
  'proton.me', 'protonmail.com', 'zoho.com', 'yandex.com', 'mail.com', 'gmx.com',
]);

type Tx = Prisma.TransactionClient;

/** Hai admin cùng khai một tên miền: người sau chờ người trước ghi xong rồi mới kiểm tra trùng. */
async function checkDomains(tx: Tx, domains: string[], exceptId: string | null) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('university-email-domains'))`;
  const publicDomain = domains.find((d) => PUBLIC_DOMAINS.has(d));
  if (publicDomain) {
    const message = `“${publicDomain}” là email công cộng, không dùng làm email trường được.`;
    throw new BadRequestError(message, { emailDomains: message }).withCode('PUBLIC_EMAIL_DOMAIN');
  }
  const owner = await tx.university.findFirst({
    where: { emailDomains: { hasSome: domains }, ...(exceptId && { id: { not: exceptId } }) },
    select: { name: true, emailDomains: true },
  });
  if (owner) {
    const taken = domains.find((d) => owner.emailDomains.includes(d));
    const message = `“${taken}” đang thuộc ${owner.name}.`;
    throw new ConflictError(message, { emailDomains: message }).withCode('DOMAIN_TAKEN');
  }
}

const UNIVERSITY_SELECT = {
  id: true,
  name: true,
  emailDomains: true,
  _count: { select: { schoolVerifications: true, majors: { where: { archivedAt: null } } } },
} satisfies Prisma.UniversitySelect;

function toView(row: Prisma.UniversityGetPayload<{ select: typeof UNIVERSITY_SELECT }>) {
  return {
    id: row.id,
    name: row.name,
    emailDomains: row.emailDomains,
    verifiedCount: row._count.schoolVerifications,
    /** Số ngành đang mở. 0 = trường chưa mở đăng ký (BR-F14b-15). */
    majorCount: row._count.majors,
  };
}

// ---------- Ngành ----------

const MAJOR_SELECT = {
  id: true,
  name: true,
  universityId: true,
  archivedAt: true,
  _count: { select: { profiles: true, studyGroups: true } },
} satisfies Prisma.MajorSelect;

type MajorRow = Prisma.MajorGetPayload<{ select: typeof MAJOR_SELECT }>;

const isUsed = (m: MajorRow) => m._count.profiles + m._count.studyGroups > 0;
const sameName = (a: string, b: string) => a.toLocaleLowerCase('vi') === b.toLocaleLowerCase('vi');

const majorView = (m: MajorRow) => ({
  id: m.id,
  name: m.name,
  studentCount: m._count.profiles,
  archived: m.archivedAt !== null,
});

/** Khóa trường để hai thao tác trên ngành của cùng trường chạy lần lượt. */
async function lockMajors(tx: Tx, universityId: string): Promise<MajorRow[]> {
  const found = await tx.$queryRaw<unknown[]>`SELECT id FROM universities WHERE id = ${universityId} FOR UPDATE`;
  if (found.length === 0) throw new NotFoundError('Không tìm thấy trường.');
  // Khóa cả dòng ngành: hồ sơ đang lưu ngành đó phải xong trước khi đếm số người dùng.
  await tx.$queryRaw`SELECT id FROM majors WHERE university_id = ${universityId} FOR UPDATE`;
  return tx.major.findMany({ where: { universityId }, select: MAJOR_SELECT });
}

async function lockMajor(tx: Tx, majorId: string) {
  const target = await tx.major.findUnique({ where: { id: majorId }, select: { universityId: true } });
  const majors = target ? await lockMajors(tx, target.universityId) : [];
  const major = majors.find((m) => m.id === majorId);
  if (!major || major.archivedAt) throw new NotFoundError('Không tìm thấy ngành.');
  return { major, majors };
}

function rejectDuplicate(majors: MajorRow[], name: string, exceptId?: string) {
  if (majors.some((m) => !m.archivedAt && m.id !== exceptId && sameName(m.name, name))) {
    const message = 'Trường đã có ngành này.';
    throw new ConflictError(message, { name: message }).withCode('MAJOR_EXISTS');
  }
}

/** Mở ngành với tên này: ngành cùng tên từng bị ẩn thì mở lại, chưa có thì tạo mới. */
async function openMajor(tx: Tx, majors: MajorRow[], universityId: string, name: string, subjectIds: string[]) {
  const hidden = majors.find((m) => m.archivedAt && sameName(m.name, name));
  const { id } = hidden
    ? await tx.major.update({ where: { id: hidden.id }, data: { archivedAt: null }, select: { id: true } })
    : await tx.major.create({ data: { id: crypto.randomUUID(), universityId, name }, select: { id: true } });
  await tx.majorSubject.createMany({ data: subjectIds.map((subjectId) => ({ majorId: id, subjectId })), skipDuplicates: true });
  return majorView(await tx.major.findUniqueOrThrow({ where: { id }, select: MAJOR_SELECT }));
}

export class UniversityService {
  static async list() {
    const rows = await prisma.university.findMany({ orderBy: { name: 'asc' }, select: UNIVERSITY_SELECT });
    return rows.map(toView);
  }

  /** BR-F14b-12, 14: tạo trường kèm cộng đồng chung do admin làm chủ. */
  static async create(adminId: string, dto: CreateUniversityDto) {
    const id = dto.shortName.toLowerCase();
    const short = dto.shortName.toUpperCase();
    const name = dto.name.includes(`(${short})`) ? dto.name : `${dto.name} (${short})`;
    const communityId = await prisma.$transaction(async (tx) => {
      await checkDomains(tx, dto.emailDomains, null);
      if (await tx.university.findUnique({ where: { id }, select: { id: true } })) {
        const message = `Tên viết tắt ${short} đã được dùng.`;
        throw new ConflictError(message, { shortName: message });
      }
      await tx.university.create({ data: { id, name, emailDomains: dto.emailDomains } });
      const community = {
        name: `Sinh viên ${short}`,
        type: 'UNIVERSITY' as const,
        visibility: 'SCHOOL_ONLY' as const,
        universityId: id,
        description: `Cộng đồng chung của sinh viên ${name}.`,
      };
      const created = await tx.community.create({
        data: {
          ...community,
          slug: slugFor(community),
          createdById: adminId,
          members: { create: { userId: adminId, role: 'OWNER' } },
          channels: { create: { name: 'general', isDefault: true, createdById: adminId } },
        },
      });
      return created.id;
    });
    await reindexCommunity(communityId);
    return toView(await prisma.university.findUniqueOrThrow({ where: { id }, select: UNIVERSITY_SELECT }));
  }

  /** BR-F14b-10: bỏ tên miền chỉ chặn đăng ký mới, tài khoản đã có không đổi. */
  static async setDomains(id: string, emailDomains: string[]) {
    return prisma.$transaction(async (tx) => {
      if (!(await tx.university.findUnique({ where: { id }, select: { id: true } }))) {
        throw new NotFoundError('Không tìm thấy trường.');
      }
      await checkDomains(tx, emailDomains, id);
      return toView(await tx.university.update({ where: { id }, data: { emailDomains }, select: UNIVERSITY_SELECT }));
    });
  }

  /** Ngành đang mở, và ngành đã ẩn còn người dùng. */
  static async listMajors(universityId: string) {
    const university = await prisma.university.findUnique({ where: { id: universityId }, select: { id: true } });
    if (!university) throw new NotFoundError('Không tìm thấy trường.');
    const rows = await prisma.major.findMany({ where: { universityId }, select: MAJOR_SELECT, orderBy: { name: 'asc' } });
    return rows
      .filter((m) => !m.archivedAt || isUsed(m))
      .map(majorView)
      .sort((a, b) => Number(a.archived) - Number(b.archived));
  }

  /** BR-F14b-16: ngành mới dùng được mọi môn hiện có của trường. */
  static async addMajor(universityId: string, name: string) {
    return prisma.$transaction(async (tx) => {
      const majors = await lockMajors(tx, universityId);
      rejectDuplicate(majors, name);
      const subjects = await tx.subject.findMany({ where: { universityId }, select: { id: true } });
      return openMajor(tx, majors, universityId, name, subjects.map((s) => s.id));
    });
  }

  /** BR-F14b-17: đang có người dùng thì ẩn ngành cũ và mở ngành mang tên mới; chưa ai dùng thì sửa thẳng. */
  static async renameMajor(majorId: string, name: string) {
    return prisma.$transaction(async (tx) => {
      const { major, majors } = await lockMajor(tx, majorId);
      if (major.name === name) return majorView(major);
      rejectDuplicate(majors, name, majorId);
      if (!isUsed(major)) {
        return majorView(await tx.major.update({ where: { id: majorId }, data: { name }, select: MAJOR_SELECT }));
      }
      await tx.major.update({ where: { id: majorId }, data: { archivedAt: new Date() } });
      const subjects = await tx.majorSubject.findMany({ where: { majorId }, select: { subjectId: true } });
      return openMajor(tx, majors, major.universityId, name, subjects.map((s) => s.subjectId));
    });
  }

  /** BR-F14b-18: đang có người dùng thì chỉ ẩn khỏi danh sách chọn; chưa ai dùng thì xóa hẳn. */
  static async removeMajor(majorId: string) {
    await prisma.$transaction(async (tx) => {
      const { major, majors } = await lockMajor(tx, majorId);
      if (majors.filter((m) => !m.archivedAt).length === 1) {
        throw new ConflictError('Trường cần ít nhất một ngành đang mở. Hãy thêm ngành khác trước.').withCode('LAST_MAJOR');
      }
      if (isUsed(major)) await tx.major.update({ where: { id: majorId }, data: { archivedAt: new Date() } });
      else await tx.major.delete({ where: { id: majorId } });
    });
  }
}
