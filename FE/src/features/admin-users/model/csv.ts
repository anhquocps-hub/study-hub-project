import type { AdminUser } from './admin-user-schemas';
import { formatDateTime } from './format';

const HEADERS = ['Họ tên', 'Email', 'MSSV', 'Trường', 'Vai trò', 'Trạng thái', 'Khóa đến', 'Ngày tạo'];

/** Bọc ô theo RFC 4180; chặn công thức Excel (=, +, -, @) để tệp mở ra không tự chạy lệnh. */
function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

const when = (iso: string | null) => {
  if (!iso) return '';
  const { date, time } = formatDateTime(iso);
  return `${date} ${time.slice(0, 5)}`;
};

/** BR-F12-17: các cột của tệp CSV. Có BOM để Excel đọc đúng tiếng Việt. */
export function usersToCsv(users: Pick<AdminUser, 'fullName' | 'email' | 'studentId' | 'university' | 'role' | 'status' | 'bannedUntil' | 'createdAt'>[]): string {
  const rows = users.map((user) => [
    user.fullName,
    user.email,
    user.studentId ?? '',
    user.university?.name ?? '',
    user.role === 'ADMIN' ? 'Quản trị viên' : 'Sinh viên',
    user.status === 'BANNED' ? (user.bannedUntil ? 'Tạm khóa' : 'Đã khóa') : 'Đang hoạt động',
    user.status === 'BANNED' ? when(user.bannedUntil) : '',
    when(user.createdAt),
  ]);
  return '\uFEFF' + [HEADERS, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
}
