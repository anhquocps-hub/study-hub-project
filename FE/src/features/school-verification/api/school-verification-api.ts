// Gọi API xác minh trường (F14).
import { request } from '../../../services/http-client';
import {
  adminUniversitySchema,
  schoolVerificationSchema,
  type AdminUniversity,
  type SchoolVerification,
} from '../model/school-verification-schemas';

const json = (body: object) => JSON.stringify(body);

export async function getStatus(signal?: AbortSignal): Promise<SchoolVerification> {
  return schoolVerificationSchema.parse(await request('/me/school-verification', { signal }));
}

export async function sendCode(email: string): Promise<SchoolVerification> {
  return schoolVerificationSchema.parse(
    await request('/me/school-verification/email', { method: 'POST', body: json({ email }) }),
  );
}

export async function confirmCode(code: string): Promise<SchoolVerification> {
  return schoolVerificationSchema.parse(
    await request('/me/school-verification/confirm', { method: 'POST', body: json({ code }) }),
  );
}

export async function removeVerification(): Promise<void> {
  await request('/me/school-verification', { method: 'DELETE' });
}

export async function listUniversities(signal?: AbortSignal): Promise<AdminUniversity[]> {
  return adminUniversitySchema.array().parse(await request('/admin/universities', { signal }));
}

export async function setUniversityDomains(id: string, emailDomains: string[]): Promise<AdminUniversity> {
  return adminUniversitySchema.parse(
    await request(`/admin/universities/${encodeURIComponent(id)}`, { method: 'PATCH', body: json({ emailDomains }) }),
  );
}

export async function revokeUserVerification(userId: string): Promise<void> {
  await request(`/admin/users/${encodeURIComponent(userId)}/school-verification`, { method: 'DELETE' });
}
