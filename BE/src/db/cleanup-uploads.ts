// Dọn file upload mồ côi và mã hết hạn ngay (BR-F04-17): npm run uploads:cleanup
import 'dotenv/config';
import { prisma } from './client.js';
import { runCleanup } from '../services/cleanup.service.js';

runCleanup()
  .then((r) => console.log('Cleanup', r))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
