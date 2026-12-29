// Gọi API xác minh trường (F14).
import { request } from '../../../services/http-client';
import {
  schoolVerificationSchema,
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

export async function revokeUserVerification(userId: string): Promise<void> {
  await request(`/admin/users/${encodeURIComponent(userId)}/school-verification`, { method: 'DELETE' });
}
