import { prisma } from '../db/client.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import type { SaveAcademicDto } from '../validations/academic.validation.js';
import { reindexUser } from './search-index.js';

export interface UniversityDto {
  id: string;
  name: string;
}

export interface MajorDto {
  id: string;
  name: string;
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

export class AcademicService {
  static async getUniversities(): Promise<UniversityDto[]> {
    return prisma.university.findMany({
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  static async getMajors(universityId?: string): Promise<MajorDto[]> {
    return prisma.major.findMany({
      where: universityId ? { universityId } : undefined,
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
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
    const [university, major, validSubjects] = await Promise.all([
      prisma.university.findUnique({ where: { id: dto.universityId }, select: { id: true } }),
      prisma.major.findFirst({ where: { id: dto.majorId, universityId: dto.universityId }, select: { id: true } }),
      prisma.majorSubject.count({ where: { majorId: dto.majorId, subjectId: { in: dto.subjectIds } } }),
    ]);
    if (!university) throw new BadRequestError(INVALID, { universityId: 'Trường không tồn tại.' });
    if (!major) throw new BadRequestError(INVALID, { majorId: 'Ngành không thuộc trường đã chọn.' });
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
