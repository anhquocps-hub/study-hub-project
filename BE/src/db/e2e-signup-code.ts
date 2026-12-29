// E2E: mã đăng ký thật chỉ nằm trong email (hoặc terminal BE), nên đặt mã đã biết cho lần gửi gần nhất.
// Chỉ nhận email e2e-*. Dùng: npx tsx src/db/e2e-signup-code.ts <email> <mã 6 số>
import 'dotenv/config';
import { prisma } from './client.js';
import { signupCodeHash } from '../services/signup.service.js';

const [email, code] = process.argv.slice(2);
if (!email?.startsWith('e2e-') || !/^\d{6}$/.test(code ?? '')) {
  console.error('Cần email e2e-* và mã 6 chữ số.');
  process.exit(1);
}
const { id } = await prisma.signupChallenge.findFirstOrThrow({ where: { email }, orderBy: { createdAt: 'desc' } });
await prisma.signupChallenge.update({ where: { id }, data: { codeHash: signupCodeHash(id, code) } });
await prisma.$disconnect();
