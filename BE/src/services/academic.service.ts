import type { Prisma } from '@prisma/client';
import { prisma } from '../db/client.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import type { SaveAcademicDto } from '../validations/academic.validation.js';
import { reindexUser } from './search-index.js';

export interface UniversityDto {
  id: string;
  name: string;
  /** Đuôi email đăng ký được. Rỗng khi trường chưa có ngành (BR-F14b-15). */
  emailDomains: string[];
}

export interface MajorDto {
  id: string;
  name: string;
  /** F14b: ngành đã ẩn khỏi danh sách chọn, chỉ có khi xin kèm ngành cũ. */
  archived?: true;
}

export interface SubjectDto {
  id: string;
  code: string | null;
  name: string;
  credits: number | null;
}

export interface MyAcademicDto {
  universityId: string | null;
  majorId: string | null;
  subjectIds: string[];
}

const SUBJECT_SELECT = { id: true, code: true, name: true, credits: true } as const;
const INVALID = 'Dữ liệu không hợp lệ.';

/** BR-F14b-19, 21: ngành phải thuộc trường và đang mở; ngành đang dùng thì giữ được dù đã ẩn. */
export async function assertMajor(
  db: Prisma.TransactionClient,
  universityId: string,
  majorId: string,
  currentMajorId: string | null,
  field = 'majorId',
) {
  const major = await db.major.findFirst({ where: { id: majorId, universityId }, select: { archivedAt: true } });
  const message = !major ? 'Ngành không thuộc trường đã chọn.' : 'Ngành này không còn trong danh sách chọn của trường.';
  if (!major || (major.archivedAt && majorId !== currentMajorId)) throw new BadRequestError(message, { [field]: message });
}

export class AcademicService {
  static async getUniversities(): Promise<UniversityDto[]> {
    const rows = await prisma.university.findMany({
      select: { id: true, name: true, emailDomains: true, _count: { select: { majors: { where: { archivedAt: null } } } } },
      orderBy: { name: 'asc' },
    });
    return rows.map(({ _count, ...u }) => ({ ...u, emailDomains: _count.majors > 0 ? u.emailDomains : [] }));
  }

  /**
   * Ngành đang mở của trường. `includeArchived` thêm ngành đã ẩn còn người dùng (BR-F14b-20),
   * cho bộ lọc tìm kiếm và để hiện ngành hiện tại của người đang ở ngành cũ.
   */
  static async getMajors(universityId?: string, includeArchived = false): Promise<MajorDto[]> {
    const visible: Prisma.MajorWhereInput = includeArchived
      ? { OR: [{ archivedAt: null }, { profiles: { some: {} } }, { studyGroups: { some: {} } }] }
      : { archivedAt: null };
    const rows = await prisma.major.findMany({
      where: { ...visible, ...(universityId && { universityId }) },
      select: { id: true, name: true, archivedAt: true },
      orderBy: { name: 'asc' },
    });
    return rows.map((m) => ({ id: m.id, name: m.name, ...(m.archivedAt && { archived: true }) }));
  }

  /** Môn của một ngành. Ngành không thuộc trường đã chọn thì trả danh sách rỗng, giống khi ngành chưa có môn. */
  static async getSubjects(universityId: string, majorId: string): Promise<SubjectDto[]> {
    return prisma.subject.findMany({
      where: { universityId, majors: { some: { majorId, major: { universityId } } } },
      select: SUBJECT_SELECT,
      orderBy: [{ code: 'asc' }, { name: 'asc' }],
    });
  }

  static async getMyAcademic(userId: string): Promise<MyAcademicDto> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        universityId: true,
        profile: { select: { majorId: true } },
        subjects: { select: { subjectId: true } },
      },
    });
    if (!user) throw new NotFoundError('Không tìm thấy người dùng.');
    return {
      universityId: user.universityId,
      majorId: user.profile?.majorId ?? null,
      subjectIds: user.subjects.map((s) => s.subjectId),
    };
  }

  /**
   * Lưu trường, ngành, môn đang học. Ngành phải thuộc trường, môn phải thuộc ngành.
   * Có đủ trường + ngành nên đánh dấu profileCompleted, giống PATCH /profiles/me.
   */
  static async saveMyAcademic(userId: string, dto: SaveAcademicDto): Promise<MyAcademicDto> {
    const [university, me, validSubjects] = await Promise.all([
      prisma.university.findUnique({ where: { id: dto.universityId }, select: { id: true } }),
      prisma.profile.findUnique({ where: { userId }, select: { majorId: true } }),
      prisma.majorSubject.count({ where: { majorId: dto.majorId, subjectId: { in: dto.subjectIds } } }),
    ]);
    if (!university) throw new BadRequestError(INVALID, { universityId: 'Trường không tồn tại.' });
    await assertMajor(prisma, dto.universityId, dto.majorId, me?.majorId ?? null);
    if (validSubjects !== dto.subjectIds.length) {
      throw new BadRequestError(INVALID, { subjectIds: 'Có môn không thuộc ngành đã chọn.' });
    }

    await prisma.$transaction([
      prisma.user.update({
        where: { id: userId },
        data: { universityId: dto.universityId, profileCompleted: true },
      }),
      prisma.profile.upsert({
        where: { userId },
        create: { userId, majorId: dto.majorId },
        update: { majorId: dto.majorId },
      }),
      prisma.userSubject.deleteMany({ where: { userId } }),
      prisma.userSubject.createMany({ data: dto.subjectIds.map((subjectId) => ({ userId, subjectId })) }),
    ]);
    await reindexUser(userId);
    return { universityId: dto.universityId, majorId: dto.majorId, subjectIds: dto.subjectIds };
  }
}
