import { Prisma, type SpaceJoinSource } from '@prisma/client';
import { prisma } from '../db/client.js';
import { canOwnerSetStatus, statusAfterMemberAdded, takesSeat } from '../policies/recruitment.policy.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import { nameKey } from '../utils/slug.js';
import type {
  ProjectInput,
  SeekingInput,
  StudyGroupInput,
  UpdateRecruitmentDto,
} from '../validations/recruitment.validation.js';
import { assertMajor } from './academic.service.js';
import type { Actor } from './community.service.js';
import { reindexPost, searchTextOf } from './search-index.js';

const NO_RECRUITMENT = 'Bài viết này không có thông tin tuyển.';
const FULL_MESSAGE = 'Nhóm đã đủ người, không thể mở lại tuyển.';

// ---------- Đọc ----------

/** Những gì cần đọc kèm bài để dựng `recruitment` và `seeking` cho người đang xem. */
export function recruitmentInclude(viewerId: string) {
  return {
    project: true,
    studyGroup: { include: { subject: true, university: true, major: true } },
    space: { select: { id: true, members: { where: { status: 'ACTIVE' }, select: { userId: true, joinedVia: true } } } },
    joinRequests: { where: { userId: viewerId }, select: { status: true } },
    invitations: {
      where: { inviteeId: viewerId },
      select: { id: true, status: true },
      orderBy: { createdAt: 'desc' },
      take: 1,
    },
    _count: { select: { joinRequests: { where: { status: 'PENDING' } } } },
  } satisfies Prisma.RecruitmentInclude;
}

type RecruitmentRow = Prisma.RecruitmentGetPayload<{ include: ReturnType<typeof recruitmentInclude> }>;

/** Số thành viên đang ở trong nhóm, không tính owner (BR-F05-04). Chưa có Space (F07) thì là 0. */
function acceptedCountOf(row: { ownerId: string; space: { members: { userId: string; joinedVia: SpaceJoinSource }[] } | null }) {
  return row.space?.members.filter((m) => takesSeat(m, row.ownerId)).length ?? 0;
}

/** Đúng schema `Recruitment` trong openapi.yaml. */
export function toRecruitmentView(row: RecruitmentRow, viewerId: string) {
  const isOwner = row.ownerId === viewerId;
  const isMember = !isOwner && Boolean(row.space?.members.some((m) => m.userId === viewerId));
  const sg = row.studyGroup;
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    maxMembers: row.maxMembers,
    acceptedCount: acceptedCountOf(row),
    project: row.project && {
      projectName: row.project.projectName,
      techStack: row.project.techStack,
      roles: row.project.roles as { role: string; count: number }[],
      levels: row.project.levels,
      duration: row.project.duration,
    },
    studyGroup: sg && {
      universityId: sg.universityId ?? '',
      universityName: sg.university?.name ?? '',
      majorId: sg.majorId,
      majorName: sg.major?.name ?? null,
      subjectId: sg.subjectId,
      subjectName: sg.subject.name,
      academicYear: sg.academicYear,
      semester: sg.semester,
      classBased: sg.classBased,
      teacher: sg.teacher,
      classCode: sg.classCode,
      goal: sg.goal,
      schedule: sg.schedule,
      learningMode: sg.learningMode,
      maxMembers: row.maxMembers,
    },
    // BR-F07-12: chỉ owner và thành viên thấy Space.
    spaceId: isOwner || isMember ? (row.space?.id ?? null) : null,
    viewer: {
      isOwner,
      isMember,
      joinRequestStatus: row.joinRequests[0]?.status ?? null,
      invitationId: row.invitations[0]?.id ?? null,
      invitationStatus: row.invitations[0]?.status ?? null,
    },
    /** Chỉ owner thấy: số yêu cầu đang chờ duyệt (nút "Yêu cầu tham gia (n)"). */
    pendingRequestCount: isOwner ? row._count.joinRequests : null,
  };
}

export function toSeekingView(row: { skills: Prisma.JsonValue; desiredRole: string; availableTime: string | null }) {
  return {
    skills: Array.isArray(row.skills) ? (row.skills as { name: string; level?: string }[]) : [],
    desiredRole: row.desiredRole,
    availableTime: row.availableTime,
  };
}

// ---------- Ghi ----------

const roleTotal = (project: ProjectInput) => project.roles.reduce((sum, r) => sum + r.count, 0);

function projectData(project: ProjectInput) {
  return {
    projectName: project.projectName,
    techStack: project.techStack,
    roles: project.roles,
    levels: project.levels,
    duration: project.duration,
  };
}

/**
 * Kiểm tra trường / ngành / môn của nhóm học và trả về subjectId dùng được.
 * BR-F05-11: môn chọn từ danh sách; tên môn mới trùng không dấu với môn sẵn có thì dùng môn đó,
 * chưa có thì tạo và gắn vào ngành.
 */
async function resolveStudyGroup(tx: Prisma.TransactionClient, sg: StudyGroupInput, currentMajorId: string | null) {
  const university = await tx.university.findUnique({ where: { id: sg.universityId } });
  if (!university) throw new BadRequestError('Trường không tồn tại.', { 'studyGroup.universityId': 'Trường không tồn tại.' });
  if (sg.majorId) await assertMajor(tx, sg.universityId, sg.majorId, currentMajorId, 'studyGroup.majorId');

  if (sg.subjectId) {
    const subject = await tx.subject.findUnique({
      where: { id: sg.subjectId },
      include: { majors: { select: { majorId: true } } },
    });
    const inMajor = !sg.majorId || subject?.majors.some((m) => m.majorId === sg.majorId);
    if (!subject || subject.universityId !== sg.universityId || !inMajor) {
      throw new BadRequestError('Môn học không thuộc ngành đã chọn.', { 'studyGroup.subjectId': 'Môn học không thuộc ngành đã chọn.' });
    }
    return subject.id;
  }

  const name = sg.newSubjectName ?? '';
  const key = nameKey(name);
  const subject =
    (await tx.subject.findUnique({ where: { universityId_nameKey: { universityId: sg.universityId, nameKey: key } } })) ??
    (await tx.subject.create({ data: { universityId: sg.universityId, name, nameKey: key } }));
  if (sg.majorId) {
    await tx.majorSubject.upsert({
      where: { majorId_subjectId: { majorId: sg.majorId, subjectId: subject.id } },
      update: {},
      create: { majorId: sg.majorId, subjectId: subject.id },
    });
  }
  return subject.id;
}

/** `currentMajorId`: ngành bài đang có. Sửa bài thì giữ được ngành đã ẩn, đăng bài mới thì không (BR-F14b-21). */
async function studyGroupData(tx: Prisma.TransactionClient, sg: StudyGroupInput, currentMajorId: string | null = null) {
  return {
    universityId: sg.universityId,
    majorId: sg.majorId,
    subjectId: await resolveStudyGroup(tx, sg, currentMajorId),
    academicYear: sg.academicYear,
    semester: sg.semester,
    classBased: sg.classBased,
    teacher: sg.classBased ? sg.teacher : null,
    teacherKey: sg.classBased && sg.teacher ? searchTextOf([sg.teacher]) : null,
    classCode: sg.classBased ? sg.classCode : null,
    goal: sg.goal,
    schedule: sg.schedule,
    learningMode: sg.learningMode,
  };
}

/** Tạo phần F05 của bài trong cùng transaction với bài (AC-F05-01). */
export async function createPostDetails(
  tx: Prisma.TransactionClient,
  postId: string,
  ownerId: string,
  dto: { project: ProjectInput | null; studyGroup: StudyGroupInput | null; seeking: SeekingInput | null },
) {
  if (dto.project) {
    await tx.recruitment.create({
      data: {
        postId,
        ownerId,
        kind: 'PROJECT',
        maxMembers: roleTotal(dto.project),
        project: { create: projectData(dto.project) },
      },
    });
  } else if (dto.studyGroup) {
    await tx.recruitment.create({
      data: {
        postId,
        ownerId,
        kind: 'STUDY_GROUP',
        maxMembers: dto.studyGroup.maxMembers,
        studyGroup: { create: await studyGroupData(tx, dto.studyGroup) },
      },
    });
  } else if (dto.seeking) {
    await tx.projectSeeking.create({ data: { postId, ...dto.seeking } });
  }
}

/** Bài tuyển còn hiện được, người gọi phải là owner. FIND_PROJECT / bài thường → 404 (AC-F05-14). */
async function findOwnRecruitment(postId: string, actor: Actor, viewerCanSee: (postId: string) => Promise<unknown>) {
  await viewerCanSee(postId);
  const row = await prisma.recruitment.findUnique({ where: { postId }, include: recruitmentInclude(actor.userId) });
  if (!row) throw new NotFoundError(NO_RECRUITMENT);
  if (row.ownerId !== actor.userId) throw new ForbiddenError('Chỉ chủ bài mới thay đổi được thông tin tuyển.');
  return row;
}

export class RecruitmentService {
  /** BR-F05-06: chỉ owner; không giảm số chỗ dưới số người đã nhận; đổi số chỗ thì tính lại FULL / RECRUITING. */
  static async update(postId: string, actor: Actor, dto: UpdateRecruitmentDto, canSee: (postId: string) => Promise<unknown>) {
    const row = await findOwnRecruitment(postId, actor, canSee);
    const wrongKind = (row.kind === 'PROJECT' && !dto.project) || (row.kind === 'STUDY_GROUP' && !dto.studyGroup);
    if (wrongKind) {
      const field = row.kind === 'PROJECT' ? 'project' : 'studyGroup';
      throw new BadRequestError('Thông tin tuyển không khớp loại bài.', { [field]: 'Thiếu thông tin cho loại bài này.' });
    }
    const maxMembers = dto.project ? roleTotal(dto.project) : (dto.studyGroup?.maxMembers ?? row.maxMembers);
    const accepted = acceptedCountOf(row);
    if (maxMembers < accepted) {
      throw new ConflictError(`Nhóm đã có ${accepted} thành viên, không thể giảm số chỗ xuống ${maxMembers}.`);
    }
    const status = statusAfterMemberAdded(row.status, accepted, maxMembers);

    await prisma.$transaction(async (tx) => {
      await tx.recruitment.update({ where: { id: row.id }, data: { maxMembers, status } });
      if (dto.project) await tx.projectRequirement.update({ where: { recruitmentId: row.id }, data: projectData(dto.project) });
      if (dto.studyGroup) {
        await tx.studyGroupDetail.update({ where: { recruitmentId: row.id }, data: await studyGroupData(tx, dto.studyGroup, row.studyGroup?.majorId ?? null) });
      }
      await reindexPost(postId, tx);
    });
  }

  /** BR-F05-05: RECRUITING / FULL → CLOSED. */
  static async close(postId: string, actor: Actor, canSee: (postId: string) => Promise<unknown>) {
    const row = await findOwnRecruitment(postId, actor, canSee);
    if (row.status === 'CLOSED') throw new ConflictError('Bài đã ngừng tuyển rồi.');
    return RecruitmentService.setStatus(row, 'CLOSED', actor);
  }

  /** BR-F05-05: CLOSED → RECRUITING khi còn chỗ (AC-F05-12). */
  static async reopen(postId: string, actor: Actor, canSee: (postId: string) => Promise<unknown>) {
    const row = await findOwnRecruitment(postId, actor, canSee);
    if (row.status !== 'CLOSED') throw new ConflictError('Bài đang tuyển, không cần mở lại.');
    if (!canOwnerSetStatus(row.status, 'RECRUITING', { accepted: acceptedCountOf(row), max: row.maxMembers })) {
      throw new ConflictError(FULL_MESSAGE);
    }
    return RecruitmentService.setStatus(row, 'RECRUITING', actor);
  }

  private static async setStatus(row: RecruitmentRow, status: 'CLOSED' | 'RECRUITING', actor: Actor) {
    const updated = await prisma.recruitment.update({
      where: { id: row.id },
      data: { status },
      include: recruitmentInclude(actor.userId),
    });
    return toRecruitmentView(updated, actor.userId);
  }
}
