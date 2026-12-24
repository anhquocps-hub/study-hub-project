// Gọi Profile API.
import { request } from '../../../services/http-client';
import type { ProfileUpdate } from '../model/profile-form';
import { profileSchema, type Profile } from '../model/profile-schemas';

/** userId = 'me' để lấy hồ sơ của chính người đang đăng nhập. */
export async function getProfile(userId: string, signal?: AbortSignal): Promise<Profile> {
  const path = userId === 'me' ? '/profiles/me' : `/profiles/${encodeURIComponent(userId)}`;
  return profileSchema.parse(await request(path, { signal }));
}

export type ProfileImageKind = 'avatar' | 'cover';

/** Đặt ảnh đại diện / ảnh bìa (ảnh đã cắt sẵn ở FE). Trả hồ sơ đã cập nhật. */
export async function setProfileImage(kind: ProfileImageKind, image: Blob): Promise<Profile> {
  const body = new FormData();
  const ext = image.type === 'image/png' ? 'png' : image.type === 'image/jpeg' ? 'jpg' : 'webp';
  body.append('file', image, `${kind}.${ext}`);
  return profileSchema.parse(await request(`/profiles/me/${kind}`, { method: 'PUT', body }));
}

/** Gỡ ảnh, quay về ảnh mặc định. */
export async function removeProfileImage(kind: ProfileImageKind): Promise<Profile> {
  return profileSchema.parse(await request(`/profiles/me/${kind}`, { method: 'DELETE' }));
}

export async function updateMyProfile(input: ProfileUpdate): Promise<Profile> {
  const data = await request('/profiles/me', { method: 'PATCH', body: JSON.stringify(input) });
  return profileSchema.parse(data);
}
