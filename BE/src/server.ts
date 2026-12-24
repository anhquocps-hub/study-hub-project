import 'dotenv/config';
import { app } from './app.js';
import { prisma } from './db/client.js';
import { initRealtime } from './services/realtime.js';
import { reindexMissing } from './services/search-index.js';
import { scheduleCleanup } from './services/cleanup.service.js';

const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => {
  console.log(`BE listening on http://localhost:${port}`);
});
const io = initRealtime(server);

// F06: dữ liệu tạo trước khi có cột search_text (hoặc chèn thẳng vào DB) được dựng chỉ mục một lần.
reindexMissing()
  .then((n) => {
    if (n.posts + n.users + n.communities + n.teachers > 0) console.log('Search index rebuilt', n);
  })
  .catch((error: unknown) => console.error('Search index rebuild failed', error));

// BR-F04-17: dọn file upload mồ côi và mã hết hạn, chạy ngay rồi mỗi giờ.
const stopCleanup = scheduleCleanup();

async function shutdown() {
  stopCleanup();
  await io.close();
  server.close();
  await prisma.$disconnect();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
