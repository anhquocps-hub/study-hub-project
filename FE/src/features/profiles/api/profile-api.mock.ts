// Mock Profile API, dùng khi VITE_USE_MOCK_API=true. Dữ liệu nằm ở src/test/mock-db.ts.
import { MOCK_MAJORS, MOCK_UNIVERSITIES, mockDb } from '../../../test/mock-db';
import { ApiError } from '../../../services/http-client';
import { mockSchool } from '../../../test/mock-school';
import type { ProfileUpdate } from '../model/profile-form';
import type { Profile } from '../model/profile-schemas';
import type { ProfileImageKind } from './profile-api';

export async function getProfile(userId: string, signal?: AbortSignal): Promise<Profile> {
  await mockDb.delay(400);
  signal?.throwIfAborted();
  const sessionUserId = mockDb.session.getUserId();
  if (!sessionUserId) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');

  const isMe = userId === 'me' || userId === sessionUserId;
  const profile = mockDb.getProfile(isMe ? sessionUserId : userId);
  if (!profile) throw new ApiError(404, 'Không tìm thấy người dùng.');
  const withBadge = { ...profile, schoolVerified: mockSchool.isVerified(profile.userId, profile.university?.id) };
  // Giống BE: không trả MSSV của người khác
  return isMe ? withBadge : { ...withBadge, studentId: null };
}

export async function updateMyProfile(input: ProfileUpdate): Promise<Profile> {
  await mockDb.delay(600);
  const sessionUserId = mockDb.session.getUserId();
  if (!sessionUserId) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  const current = mockDb.getProfile(sessionUserId);
  if (!current) throw new ApiError(404, 'Không tìm thấy người dùng.');

  const university = MOCK_UNIVERSITIES.find((item) => item.id === input.universityId);
  if (!university) throw new ApiError(400, 'Dữ liệu không hợp lệ.', { universityId: 'Trường không tồn tại.' });
  const major = (MOCK_MAJORS[input.universityId] ?? []).find((item) => item.id === input.majorId);
  if (!major) throw new ApiError(400, 'Dữ liệu không hợp lệ.', { majorId: 'Ngành không thuộc trường đã chọn.' });

  return mockDb.saveProfile({
    ...current,
    fullName: input.fullName,
    studentId: input.studentId,
    university,
    major,
    cohort: input.cohort,
    bio: input.bio,
    skills: input.skills,
    interests: input.interests,
    links: input.links,
  });
}

function requireMe(): Profile {
  const sessionUserId = mockDb.session.getUserId();
  if (!sessionUserId) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  const current = mockDb.getProfile(sessionUserId);
  if (!current) throw new ApiError(404, 'Không tìm thấy người dùng.');
  return current;
}

const FIELD = { avatar: 'avatarUrl', cover: 'coverUrl' } as const;

/** Mock: giữ ảnh dạng data URL để còn hiện sau khi tải lại trang (sessionStorage). */
export async function setProfileImage(kind: ProfileImageKind, image: Blob): Promise<Profile> {
  await mockDb.delay(500);
  const current = requireMe();
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(image.type)) {
    throw new ApiError(400, 'Chỉ nhận ảnh JPEG, PNG hoặc WebP, tối đa 5 MB.');
  }
  if (image.size > 5 * 1024 * 1024) throw new ApiError(400, 'Ảnh vượt quá 5 MB.');
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new ApiError(400, 'Không đọc được ảnh gửi lên.'));
    reader.readAsDataURL(image);
  });
  return mockDb.saveProfile({ ...current, [FIELD[kind]]: url });
}

export async function removeProfileImage(kind: ProfileImageKind): Promise<Profile> {
  await mockDb.delay(300);
  return mockDb.saveProfile({ ...requireMe(), [FIELD[kind]]: null });
}
