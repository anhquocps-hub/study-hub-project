// Xóa dữ liệu do E2E tạo: tài khoản e2e-*@example.com, kèm bài viết, yêu cầu, tin nhắn (cascade) và Space họ làm chủ.
import 'dotenv/config';
import { prisma } from './client.js';

const users = await prisma.user.findMany({
  where: { email: { startsWith: 'e2e-', endsWith: '@example.com' } },
  select: { id: true },
});
const ids = users.map((u) => u.id);
const spaces = await prisma.space.deleteMany({ where: { ownerId: { in: ids } } });
const deleted = await prisma.user.deleteMany({ where: { id: { in: ids } } });
console.log(`E2E cleanup: ${deleted.count} tài khoản, ${spaces.count} Space`);
await prisma.$disconnect();
