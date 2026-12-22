import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Xóa tài khoản e2e-*@example.com cùng bài, Space của họ (BE/src/db/cleanup-e2e.ts). E2E_KEEP_DATA=1 để giữ lại. */
export default function globalTeardown() {
  if (process.env.E2E_KEEP_DATA) return;
  const be = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../BE');
  execSync('npx tsx src/db/cleanup-e2e.ts', { cwd: be, stdio: 'inherit' });
}
