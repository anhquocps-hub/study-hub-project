// Xóa dữ liệu do E2E tạo: tài khoản e2e-*@example.com, kèm bài viết, yêu cầu, tin nhắn, kết bạn (cascade),
// Space và cộng đồng họ tạo, kênh của các cuộc trò chuyện 1-1.
import 'dotenv/config';
import { prisma } from './client.js';

const users = await prisma.user.findMany({
  where: { email: { startsWith: 'e2e-', endsWith: '@example.com' } },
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
const deleted = await prisma.user.deleteMany({ where: { id: { in: ids } } });
console.log(`E2E cleanup: ${deleted.count} tài khoản, ${spaces.count} Space, ${communities.count} cộng đồng`);
await prisma.$disconnect();
