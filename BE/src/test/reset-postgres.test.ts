import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { prisma } from '../db/client.js';
import { AuthService } from '../services/auth.service.js';
import { BadRequestError } from '../utils/errors.js';
import { comparePassword } from '../utils/hash.js';
import { setResetOtpSenderForTest } from '../utils/mailer.js';

const email = `otp-${randomUUID()}@example.test`;
const user = await prisma.user.create({ data: { email, fullName: 'OTP test', passwordHash: 'unused' } });
const grants = prisma.passwordResetToken;
const account = { userId: user.id };
const ageOtp = () => grants.updateMany({
  where: { ...account, type: 'OTP' }, data: { createdAt: new Date(Date.now() - 120_000) },
});
const deliveries: string[] = [];
try {
  const generic = await AuthService.forgotPassword(`unknown-${email}`);
  setResetOtpSenderForTest(async () => { throw new Error('test mail failure'); });
  assert.deepEqual(await AuthService.forgotPassword(email), generic);
  assert.equal(await grants.count({ where: account }), 0);

  setResetOtpSenderForTest(async (_, otp) => { deliveries.push(otp); });
  const replies = await Promise.all([AuthService.forgotPassword(email), AuthService.forgotPassword(email)]);
  assert.deepEqual(replies, [generic, generic]);
  assert.equal(deliveries.length, 1);
  assert.match(deliveries[0], /^\d{6}$/);
  await Promise.all(Array.from({ length: 5 }, () =>
    assert.rejects(AuthService.verifyResetOtp(email, '000000'), BadRequestError)));
  await assert.rejects(AuthService.verifyResetOtp(email, deliveries[0]), BadRequestError);
  const locked = await grants.findFirstOrThrow({ where: account });
  assert.equal(locked.attempts, 5);
  assert.ok(locked.usedAt);

  async function issueGrant() {
    await ageOtp();
    await AuthService.forgotPassword(email);
    const otp = deliveries.at(-1)!;
    const { resetToken } = await AuthService.verifyResetOtp(email, otp);
    await assert.rejects(AuthService.verifyResetOtp(email, otp), BadRequestError);
    return resetToken;
  }
  const first = await issueGrant();
  const second = await issueGrant();
  await ageOtp();
  await AuthService.forgotPassword(email);
  await prisma.refreshToken.create({
    data: { ...account, tokenHash: randomUUID(), expiresAt: new Date(Date.now() + 60_000) },
  });
  const password = 'NewPassword123';
  const outcomes = await Promise.allSettled([first, second].map(token => AuthService.resetPassword(token, password)));
  assert.equal(outcomes.filter(result => result.status === 'fulfilled').length, 1);
  assert.ok(outcomes.some(result => result.status === 'rejected' && result.reason instanceof BadRequestError));
  await assert.rejects(AuthService.verifyResetOtp(email, deliveries.at(-1)!), BadRequestError);
  assert.equal(await grants.count({ where: { ...account, usedAt: null } }), 0);
  assert.equal(await prisma.refreshToken.count({ where: { ...account, revokedAt: null } }), 0);
  const updated = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.ok(await comparePassword(password, updated.passwordHash));
  console.log('OTP PostgreSQL tests passed');
} finally {
  setResetOtpSenderForTest(null);
  await prisma.user.delete({ where: { id: user.id } });
  await prisma.$disconnect();
}
