import { prisma } from '../db/client.js';
import type { ViewerSchool } from '../policies/community.policy.js';

/** F14 — xác minh trường. Bản ghi được tạo lúc đăng ký bằng email trường (F14b, signup.service.ts). */

/** Dùng trong `select` của Prisma để biết người dùng đã xác minh trường nào. */
export const verificationSelect = { schoolVerification: { select: { universityId: true } } } as const;

/** Xác minh chỉ có hiệu lực khi trùng trường trong hồ sơ. */
export function isSchoolVerified(user: {
  universityId: string | null;
  schoolVerification: { universityId: string } | null;
}): boolean {
  return user.universityId !== null && user.schoolVerification?.universityId === user.universityId;
}

export async function schoolOf(userId: string | null): Promise<ViewerSchool> {
  if (!userId) return { universityId: null, schoolVerified: false };
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { universityId: true, role: true, ...verificationSelect },
  });
  if (!user) return { universityId: null, schoolVerified: false };
  return { universityId: user.universityId, schoolVerified: isSchoolVerified(user), isAdmin: user.role === 'ADMIN' };
}
