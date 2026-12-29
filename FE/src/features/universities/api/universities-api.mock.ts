// Mock API quản lý trường và ngành (F14b). Trường và ngành sửa thẳng trong mock-db (bộ nhớ, tải lại trang là hết).
import { ApiError } from '../../../services/http-client';
import { MOCK_MAJORS, MOCK_SUBJECTS, MOCK_UNIVERSITIES, mockDb, type MockMajor } from '../../../test/mock-db';
import { mockSchool } from '../../../test/mock-school';
import { domainsError, type AdminMajor, type AdminUniversity, type CreateUniversityInput } from '../model/university-schemas';

const PUBLIC_DOMAINS = ['gmail.com', 'outlook.com', 'hotmail.com', 'yahoo.com', 'icloud.com'];

function toUniversity(id: string): AdminUniversity {
  const university = MOCK_UNIVERSITIES.find((u) => u.id === id);
  if (!university) throw new ApiError(404, 'Không tìm thấy trường.');
  const store = mockSchool.read();
  return {
    id,
    name: university.name,
    emailDomains: store.domains[id] ?? [],
    verifiedCount: Object.values(store.verified).filter((v) => v.universityId === id).length,
    majorCount: (MOCK_MAJORS[id] ?? []).filter((m) => !m.archived).length,
  };
}

function checkDomains(domains: string[], exceptId: string | null) {
  const fail = (status: number, message: string, code?: string) => {
    throw new ApiError(status, message, { emailDomains: message }, code ? { code } : undefined);
  };
  const bad = domainsError(domains);
  if (bad) fail(400, bad);
  const open = domains.find((d) => PUBLIC_DOMAINS.includes(d));
  if (open) fail(400, `“${open}” là email công cộng, không dùng làm email trường được.`, 'PUBLIC_EMAIL_DOMAIN');
  for (const [id, owned] of Object.entries(mockSchool.read().domains)) {
    const taken = id !== exceptId && domains.find((d) => owned.includes(d));
    if (taken) fail(409, `“${taken}” đang thuộc ${toUniversity(id).name}.`, 'DOMAIN_TAKEN');
  }
}

const sameName = (a: string, b: string) => a.toLocaleLowerCase('vi') === b.toLocaleLowerCase('vi');
const studentsOf = (universityId: string, majorId: string) =>
  mockDb.listAccounts().filter((a) => a.profile.university?.id === universityId && a.profile.major?.id === majorId).length;

const toMajor = (universityId: string, major: MockMajor): AdminMajor => ({
  id: major.id,
  name: major.name,
  studentCount: studentsOf(universityId, major.id),
  archived: Boolean(major.archived),
});

function findMajor(majorId: string): { universityId: string; list: MockMajor[]; major: MockMajor } {
  for (const [universityId, list] of Object.entries(MOCK_MAJORS)) {
    const major = list.find((m) => adminId(universityId, m) === majorId && !m.archived);
    if (major) return { universityId, list, major };
  }
  throw new ApiError(404, 'Không tìm thấy ngành.');
}

/** Mã ngành mẫu dùng chung giữa các trường ("se"): thêm mã trường để biết đang sửa ngành của trường nào. */
const adminId = (universityId: string, major: MockMajor) => `${universityId}:${major.id}`;

function rejectDuplicate(list: MockMajor[], name: string, except?: MockMajor) {
  if (list.some((m) => m !== except && !m.archived && sameName(m.name, name))) {
    throw new ApiError(409, 'Trường đã có ngành này.', { name: 'Trường đã có ngành này.' }, { code: 'MAJOR_EXISTS' });
  }
}

export async function listUniversities(): Promise<AdminUniversity[]> {
  await mockDb.delay(300);
  return MOCK_UNIVERSITIES.map((u) => toUniversity(u.id));
}

export async function createUniversity(input: CreateUniversityInput): Promise<AdminUniversity> {
  await mockDb.delay(300);
  const id = input.shortName.toLowerCase();
  if (MOCK_UNIVERSITIES.some((u) => u.id === id)) {
    const message = `Tên viết tắt ${input.shortName.toUpperCase()} đã được dùng.`;
    throw new ApiError(409, message, { shortName: message });
  }
  checkDomains(input.emailDomains, null);
  MOCK_UNIVERSITIES.push({ id, name: `${input.name} (${input.shortName.toUpperCase()})` });
  MOCK_MAJORS[id] = [];
  mockSchool.update((s) => {
    s.domains[id] = input.emailDomains;
  });
  return toUniversity(id);
}

export async function setUniversityDomains(id: string, emailDomains: string[]): Promise<AdminUniversity> {
  await mockDb.delay(300);
  toUniversity(id);
  checkDomains(emailDomains, id);
  mockSchool.update((s) => {
    s.domains[id] = emailDomains;
  });
  return toUniversity(id);
}

export async function listMajors(universityId: string): Promise<AdminMajor[]> {
  await mockDb.delay(300);
  return (MOCK_MAJORS[universityId] ?? [])
    .map((m) => ({ ...toMajor(universityId, m), id: adminId(universityId, m) }))
    .filter((m) => !m.archived || m.studentCount > 0)
    .sort((a, b) => Number(a.archived) - Number(b.archived) || a.name.localeCompare(b.name, 'vi'));
}

export async function addMajor(universityId: string, name: string): Promise<AdminMajor> {
  await mockDb.delay(300);
  const list = (MOCK_MAJORS[universityId] ??= []);
  rejectDuplicate(list, name);
  const hidden = list.find((m) => m.archived && sameName(m.name, name));
  if (hidden) delete hidden.archived;
  const major = hidden ?? { id: `m-${crypto.randomUUID()}`, name };
  if (!hidden) {
    list.push(major);
    MOCK_SUBJECTS[major.id] = [];
  }
  return { ...toMajor(universityId, major), id: adminId(universityId, major) };
}

export async function renameMajor(majorId: string, name: string): Promise<AdminMajor> {
  await mockDb.delay(300);
  const { universityId, list, major } = findMajor(majorId);
  rejectDuplicate(list, name, major);
  if (studentsOf(universityId, major.id) === 0) {
    major.name = name;
    return { ...toMajor(universityId, major), id: majorId };
  }
  major.archived = true;
  const next = await addMajor(universityId, name);
  MOCK_SUBJECTS[next.id.split(':')[1]] = MOCK_SUBJECTS[major.id] ?? [];
  return next;
}

export async function removeMajor(majorId: string): Promise<void> {
  await mockDb.delay(300);
  const { universityId, list, major } = findMajor(majorId);
  if (list.filter((m) => !m.archived).length === 1) {
    throw new ApiError(409, 'Trường cần ít nhất một ngành đang mở. Hãy thêm ngành khác trước.', {}, { code: 'LAST_MAJOR' });
  }
  if (studentsOf(universityId, major.id) > 0) major.archived = true;
  else list.splice(list.indexOf(major), 1);
}
