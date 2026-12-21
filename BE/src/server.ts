import 'dotenv/config';
import { app } from './app.js';
import { prisma } from './db/client.js';
import { initRealtime } from './services/realtime.js';

const port = Number(process.env.PORT ?? 3000);
const server = app.listen(port, () => {
  console.log(`BE listening on http://localhost:${port}`);
});
const io = initRealtime(server);

async function shutdown() {
  await io.close();
  server.close();
  await prisma.$disconnect();
}

process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
