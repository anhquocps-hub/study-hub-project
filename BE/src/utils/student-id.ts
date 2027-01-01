/**
 * BR-F14b-22: lấy MSSV từ phần trước @ của email trường, chỉ khi phần đó toàn chữ số (6–12 số).
 * Trường đặt email theo tên ("an.nguyen@…") thì trả null, sinh viên tự điền trong hồ sơ.
 */
export function studentIdFromEmail(email: string): string | null {
  return /^(\d{6,12})@/.exec(email)?.[1] ?? null;
}
