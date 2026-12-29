// Dựng dữ liệu quay video demo PR #48 (chặn thành viên, admin gỡ ảnh hồ sơ): npm run db:seed:demo
// Chạy lại bao nhiêu lần cũng được: xóa dữ liệu demo cũ rồi tạo lại từ đầu. Cần chạy `npm run db:seed` trước.
import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { crc32, deflateSync } from 'node:zlib';
import { prisma } from './client.js';
import { CommunityService, slugFor } from '../services/community.service.js';
import { PROFILE_DIR } from '../services/profile-media.service.js';
import { ReportService } from '../services/report.service.js';
import { reindexUser } from '../services/search-index.js';
import { hashPassword } from '../utils/hash.js';

const OWNER_EMAIL = 'demo@studyhub.vn';
const PASSWORD = 'Demo12345';
const PEOPLE = [
  { key: 'b', email: 'demo-b@studyhub.vn', fullName: 'Trần Văn B', studentId: '22110001' },
  { key: 'c', email: 'demo-c@studyhub.vn', fullName: 'Lê Thị C', studentId: '22110002' },
] as const;
const COMMUNITY = {
  name: 'Demo chặn thành viên',
  type: 'INTEREST' as const,
  visibility: 'PUBLIC' as const,
  description: 'Cộng đồng dựng sẵn để quay video demo tính năng chặn thành viên.',
};

/** Ảnh PNG một màu, có dải ngang nhạt hơn ở giữa: đủ để thấy rõ ảnh đã đặt / đã gỡ. */
function png(width: number, height: number, [r, g, b]: [number, number, number]): Buffer {
  const row = Buffer.alloc(1 + width * 3);
  const rows: Buffer[] = [];
  for (let y = 0; y < height; y++) {
    const band = Math.abs(y - height / 2) < height / 8;
    for (let x = 0; x < width; x++) {
      row[1 + x * 3] = band ? Math.min(255, r + 60) : r;
      row[2 + x * 3] = band ? Math.min(255, g + 60) : g;
      row[3 + x * 3] = band ? Math.min(255, b + 60) : b;
    }
    rows.push(Buffer.from(row));
  }
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bit, RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function saveImage(data: Buffer) {
  const name = `${randomUUID()}.png`;
  await writeFile(path.join(PROFILE_DIR, name), data);
  return `/files/profile/${name}`;
}

const owner = await prisma.user.findUnique({ where: { email: OWNER_EMAIL } });
if (!owner) throw new Error(`Chưa có ${OWNER_EMAIL}. Chạy "npm run db:seed" trước.`);
const ownerActor = { userId: owner.id, role: owner.role };

// 1. Xóa dữ liệu demo cũ: cộng đồng, báo cáo nhắm vào B / C, ảnh hồ sơ, tài khoản.
const old = await prisma.user.findMany({
  where: { email: { in: PEOPLE.map((p) => p.email) } },
  select: { id: true, profile: { select: { avatarUrl: true, coverUrl: true } } },
});
await prisma.community.deleteMany({ where: { slug: slugFor(COMMUNITY) } });
await prisma.report.deleteMany({ where: { targetId: { in: old.map((u) => u.id) } } });
for (const url of old.flatMap((u) => [u.profile?.avatarUrl, u.profile?.coverUrl])) {
  if (url?.startsWith('/files/profile/')) await unlink(path.join(PROFILE_DIR, path.basename(url))).catch(() => undefined);
}
await prisma.user.deleteMany({ where: { id: { in: old.map((u) => u.id) } } });

// 2. Tài khoản B và C: HCMUTE, ngành Kỹ thuật phần mềm, hồ sơ đã hoàn tất.
const users: Record<string, { id: string; role: typeof owner.role }> = {};
for (const person of PEOPLE) {
  const user = await prisma.user.create({
    data: {
      fullName: person.fullName,
      email: person.email,
      passwordHash: await hashPassword(PASSWORD),
      universityId: 'hcmute',
      studentId: person.studentId,
      profileCompleted: true,
      profile: { create: { bio: '', skills: [], interests: [], majorId: 'hcmute_se', cohort: 'K22' } },
      schoolVerification: { create: { universityId: 'hcmute', email: `${person.studentId}@student.hcmute.edu.vn`, verifiedAt: new Date() } },
    },
  });
  await reindexUser(user.id);
  users[person.key] = { id: user.id, role: user.role };
}

// 3. B có ảnh đại diện (xanh) và ảnh bìa (cam) để Admin gỡ.
await prisma.profile.update({
  where: { userId: users.b!.id },
  data: {
    avatarUrl: await saveImage(png(256, 256, [42, 157, 143])),
    coverUrl: await saveImage(png(1200, 360, [231, 111, 81])),
  },
});

// 4. Cộng đồng công khai của Sinh viên Demo, B và C đã tham gia.
const community = await CommunityService.create(ownerActor, COMMUNITY);
await CommunityService.join(community.id, { userId: users.b!.id, role: users.b!.role });
await CommunityService.join(community.id, { userId: users.c!.id, role: users.c!.role });

// 5. C báo cáo hồ sơ của B: Admin thấy trong hàng chờ, chọn "Gỡ ảnh hồ sơ".
await ReportService.create(
  { userId: users.c!.id, role: users.c!.role },
  { targetType: 'USER', targetId: users.b!.id, reason: 'INAPPROPRIATE', description: 'Ảnh đại diện và ảnh bìa không phù hợp.' },
);

console.log(`
Đã dựng dữ liệu demo.
  Chủ cộng đồng : ${OWNER_EMAIL} / demo1234
  Người bị chặn : ${PEOPLE[0].email} / ${PASSWORD} (${PEOPLE[0].fullName}, có ảnh đại diện + ảnh bìa)
  Người báo cáo : ${PEOPLE[1].email} / ${PASSWORD} (${PEOPLE[1].fullName})
  Admin         : admin@studyhub.vn / demo1234
  Cộng đồng     : ${COMMUNITY.name} → http://localhost:5173/communities/${community.id}?tab=members
  Báo cáo       : hồ sơ ${PEOPLE[0].fullName} đang chờ ở "Xử lý báo cáo vi phạm"
`);
await prisma.$disconnect();
