import { prisma } from './client.js';

/**
 * F14: tên miền email sinh viên của các trường mẫu. Admin sửa được ở trang quản trị;
 * seed chỉ điền khi trường chưa có tên miền nào để không ghi đè chỉnh sửa của admin.
 */
export const SCHOOL_EMAIL_DOMAINS: Record<string, string[]> = {
  uit: ['gm.uit.edu.vn'],
  hcmus: ['student.hcmus.edu.vn'],
  hcmut: ['hcmut.edu.vn'],
  hcmute: ['student.hcmute.edu.vn'],
  ueh: ['st.ueh.edu.vn'],
  ussh: ['hcmussh.edu.vn'],
};

export async function seedSchoolDomains() {
  for (const [id, emailDomains] of Object.entries(SCHOOL_EMAIL_DOMAINS)) {
    await prisma.university.updateMany({ where: { id, emailDomains: { isEmpty: true } }, data: { emailDomains } });
  }
}

/**
 * Tài khoản mẫu (@studyhub.vn) coi như đã xác minh trường, để demo vào được cộng đồng nội bộ trường.
 * Email trường là email giả theo tên tài khoản, ví dụ demo@student.hcmute.edu.vn.
 */
export async function verifySeedUsers() {
  const users = await prisma.user.findMany({
    where: { email: { endsWith: '@studyhub.vn' }, role: 'USER', universityId: { not: null }, schoolVerification: null },
    select: { id: true, email: true, universityId: true },
  });
  for (const u of users) {
    const domain = SCHOOL_EMAIL_DOMAINS[u.universityId!]?.[0];
    if (!domain) continue;
    const email = `${u.email.split('@')[0]}@${domain}`;
    await prisma.schoolVerification.upsert({
      where: { userId: u.id },
      update: {},
      create: { userId: u.id, universityId: u.universityId!, email, verifiedAt: new Date() },
    });
  }
  return users.length;
}
