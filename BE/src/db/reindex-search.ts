// Dựng lại toàn bộ chỉ mục tìm kiếm (F06): npm run db:reindex
import 'dotenv/config';
import { prisma } from './client.js';
import { reindexMissing } from '../services/search-index.js';

reindexMissing(true)
  .then((n) => console.log('Search index rebuilt', n))
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
