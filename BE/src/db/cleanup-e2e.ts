// Xóa dữ liệu do E2E tạo: tài khoản có email e2e-* và đăng ký chờ của họ, kèm bài viết, yêu cầu, tin nhắn, kết bạn (cascade),
// Space và cộng đồng họ tạo, kênh của các cuộc trò chuyện 1-1.
import 'dotenv/config';
import { unlink } from 'node:fs/promises';
import path from 'node:path';
import { PROFILE_DIR } from '../services/profile-media.service.js';
import { prisma } from './client.js';

await prisma.signupChallenge.deleteMany({ where: { email: { startsWith: 'e2e-' } } });
const users = await prisma.user.findMany({
  where: { email: { startsWith: 'e2e-' } },
  select: { id: true },
});
const ids = users.map((u) => u.id);
const directs = await prisma.directConversation.findMany({
  where: { OR: [{ userAId: { in: ids } }, { userBId: { in: ids } }] },
  select: { channelId: true },
});
await prisma.channel.deleteMany({ where: { id: { in: directs.map((d) => d.channelId) } } });
const spaces = await prisma.space.deleteMany({ where: { ownerId: { in: ids } } });
const communities = await prisma.community.deleteMany({ where: { createdById: { in: ids } } });
// Ảnh đại diện / ảnh bìa (BR-F02-10) không có bản ghi Upload: xóa file trước khi xóa hồ sơ
const profiles = await prisma.profile.findMany({ where: { userId: { in: ids } }, select: { avatarUrl: true, coverUrl: true } });
const images = profiles.flatMap((p) => [p.avatarUrl, p.coverUrl]).filter((u): u is string => !!u?.startsWith('/files/profile/'));
await Promise.all(images.map((u) => unlink(path.join(PROFILE_DIR, path.basename(u))).catch(() => undefined)));
const deleted = await prisma.user.deleteMany({ where: { id: { in: ids } } });
console.log(`E2E cleanup: ${deleted.count} tài khoản, ${spaces.count} Space, ${communities.count} cộng đồng, ${images.length} ảnh hồ sơ`);
await prisma.$disconnect();
