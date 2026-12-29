// Gọi API quản lý trường và ngành (F14b), chỉ Admin.
import { request } from '../../../services/http-client';
import {
  adminMajorSchema,
  adminUniversitySchema,
  type AdminMajor,
  type AdminUniversity,
  type CreateUniversityInput,
} from '../model/university-schemas';

const json = (body: object) => JSON.stringify(body);
const id = encodeURIComponent;

export async function listUniversities(signal?: AbortSignal): Promise<AdminUniversity[]> {
  return adminUniversitySchema.array().parse(await request('/admin/universities', { signal }));
}

export async function createUniversity(input: CreateUniversityInput): Promise<AdminUniversity> {
  return adminUniversitySchema.parse(await request('/admin/universities', { method: 'POST', body: json(input) }));
}

export async function setUniversityDomains(universityId: string, emailDomains: string[]): Promise<AdminUniversity> {
  return adminUniversitySchema.parse(
    await request(`/admin/universities/${id(universityId)}`, { method: 'PATCH', body: json({ emailDomains }) }),
  );
}

export async function listMajors(universityId: string, signal?: AbortSignal): Promise<AdminMajor[]> {
  return adminMajorSchema.array().parse(await request(`/admin/universities/${id(universityId)}/majors`, { signal }));
}

export async function addMajor(universityId: string, name: string): Promise<AdminMajor> {
  return adminMajorSchema.parse(
    await request(`/admin/universities/${id(universityId)}/majors`, { method: 'POST', body: json({ name }) }),
  );
}

export async function renameMajor(majorId: string, name: string): Promise<AdminMajor> {
  return adminMajorSchema.parse(await request(`/admin/majors/${id(majorId)}`, { method: 'PATCH', body: json({ name }) }));
}

export async function removeMajor(majorId: string): Promise<void> {
  await request(`/admin/majors/${id(majorId)}`, { method: 'DELETE' });
}
