import { describe, expect, it } from 'vitest';
import { usersToCsv } from '../model/csv';

const base = {
  fullName: 'Nguyễn An',
  email: 'an@hcmute.edu.vn',
  studentId: '21110001',
  university: { id: 'hcmute', name: 'HCMUTE' },
  role: 'USER' as const,
  status: 'ACTIVE' as const,
  bannedUntil: null,
  createdAt: '2026-12-01T03:04:05.000Z',
};

describe('usersToCsv (BR-F12-17)', () => {
  it('có BOM, dòng tiêu đề và một dòng mỗi người', () => {
    const lines = usersToCsv([base, { ...base, email: 'b@x.vn' }]).split('\r\n');
    expect(lines[0]!.startsWith('\uFEFFHọ tên,Email')).toBe(true);
    expect(lines).toHaveLength(3);
    expect(lines[1]).toContain('Nguyễn An,an@hcmute.edu.vn,21110001,HCMUTE,Sinh viên,Đang hoạt động,,');
  });

  it('bọc ô có dấu phẩy, dấu nháy và chặn công thức Excel', () => {
    const line = usersToCsv([{ ...base, fullName: 'An, "Bé"', studentId: '=HYPERLINK("x")' }]).split('\r\n')[1]!;
    expect(line.startsWith('"An, ""Bé""",')).toBe(true);
    expect(line).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('tạm khóa ghi rõ hạn, khóa vĩnh viễn để trống hạn', () => {
    const [, temp, forever] = usersToCsv([
      { ...base, status: 'BANNED', bannedUntil: '2026-12-30T10:00:00.000Z' },
      { ...base, status: 'BANNED' },
    ]).split('\r\n');
    expect(temp).toMatch(/Tạm khóa,\d{2}\/\d{2}\/2026 \d{2}:\d{2},/);
    expect(forever).toContain('Đã khóa,,');
  });
});
