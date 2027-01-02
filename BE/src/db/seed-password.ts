const DEV_PASSWORD = 'demo1234';
const MIN_LENGTH = 12;

/** Mật khẩu chung của tài khoản mẫu. Production phải tự đặt SEED_PASSWORD vì mật khẩu dev nằm công khai trong repo. */
export function seedPassword(env: NodeJS.ProcessEnv = process.env): string {
  const password = env.SEED_PASSWORD;
  if (env.NODE_ENV === 'production' && (password?.length ?? 0) < MIN_LENGTH) {
    throw new Error(`Cần đặt SEED_PASSWORD từ ${MIN_LENGTH} ký tự để chạy seed trên production.`);
  }
  return password || DEV_PASSWORD;
}

/** Chỉ in mật khẩu dev ra terminal; mật khẩu tự đặt thì không để lọt vào log. */
export function seedPasswordLabel(env: NodeJS.ProcessEnv = process.env): string {
  return env.SEED_PASSWORD ? 'SEED_PASSWORD' : DEV_PASSWORD;
}
