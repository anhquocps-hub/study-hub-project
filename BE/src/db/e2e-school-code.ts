// E2E (kịch bản H): mã xác minh trường thật chỉ in ra terminal BE, nên đặt mã đã biết cho lần gửi gần nhất.
// Chỉ nhận tài khoản e2e-*@example.com. Dùng: npx tsx src/db/e2e-school-code.ts <email> <mã 6 số>
import 'dotenv/config';
import { prisma } from './client.js';
import { hashToken } from '../utils/jwt.js';

const [email, code] = process.argv.slice(2);
if (!email?.startsWith('e2e-') || !email.endsWith('@example.com') || !/^\d{6}$/.test(code ?? '')) {
  console.error('Cần email e2e-*@example.com và mã 6 chữ số.');
  process.exit(1);
}
const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });
const latest = await prisma.schoolEmailChallenge.findFirstOrThrow({ where: { userId: user.id }, orderBy: { createdAt: 'desc' } });
await prisma.schoolEmailChallenge.update({
  where: { id: latest.id },
  data: { codeHash: hashToken(`school:${latest.id}:${code}`) },
});
await prisma.$disconnect();
