import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { academicApi } from '../features/academic/api';
import { majorLabel, selectableMajors } from '../features/academic';
import { mockDb } from '../test/mock-db';
import { AdminUniversitiesPage } from './AdminUniversitiesPage';

const openMajors = async (user: ReturnType<typeof userEvent.setup>, school: RegExp) => {
  await user.click(await screen.findByRole('button', { name: new RegExp(`Ngành của .*${school.source}`) }));
  return screen.findByRole('dialog', { name: /^Ngành · / });
};
const optionsOf = async (id: string, archived = false) => (await academicApi.getMajors(id, undefined, archived)).map(majorLabel);

describe('F14b — Admin quản lý trường và ngành', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-admin');
  });

  it('AC-F14b-07, 08: thêm trường rồi mở luôn danh sách ngành; đuôi trùng và đuôi công cộng báo lỗi tại ô', async () => {
    const user = userEvent.setup();
    render(<AdminUniversitiesPage />);
    await screen.findByRole('heading', { name: /HCMUTE/ });
    await user.click(screen.getByRole('button', { name: 'Thêm trường' }));
    const dialog = await screen.findByRole('dialog', { name: 'Thêm trường' });
    const submit = within(dialog).getByRole('button', { name: 'Thêm trường' });
    await user.click(submit);
    expect(within(dialog).getByText('Cần ít nhất một tên miền email.')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/Tên trường/), 'Trường Thử Nghiệm');
    await user.type(within(dialog).getByLabelText(/Tên viết tắt/), 'ttn');
    const domains = within(dialog).getByLabelText(/Tên miền email/);
    await user.type(domains, 'gmail.com');
    await user.click(submit);
    expect(await within(dialog).findByText(/email công cộng/)).toBeInTheDocument();
    await user.clear(domains);
    await user.type(domains, '@gm.uit.edu.vn');
    await user.click(submit);
    expect(await within(dialog).findByText(/đang thuộc .*UIT/)).toBeInTheDocument();
    await user.clear(domains);
    await user.type(domains, 'sv.ttn.edu.vn');
    await user.click(submit);

    const majors = await screen.findByRole('dialog', { name: 'Ngành · Trường Thử Nghiệm (TTN)' });
    expect(await within(majors).findByText(/Chưa có ngành nào/)).toBeInTheDocument();
    await user.type(within(majors).getByLabelText('Thêm ngành'), 'Báo chí');
    await user.click(within(majors).getByRole('button', { name: 'Thêm' }));
    expect(await within(majors).findByText('Báo chí')).toBeInTheDocument();
    await waitFor(async () => expect(await optionsOf('ttn')).toEqual(['Báo chí']));
  });

  it('AC-F14b-11, 15: đổi tên thì sinh viên cũ giữ ngành cũ, danh sách chọn chỉ còn tên mới', async () => {
    const user = userEvent.setup();
    render(<AdminUniversitiesPage />);
    const dialog = await openMajors(user, /HCMUTE/);
    await user.click(await within(dialog).findByRole('button', { name: 'Đổi tên ngành Kỹ thuật phần mềm' }));
    const input = within(dialog).getByLabelText('Tên ngành mới');
    expect(within(dialog).getByText(/sinh viên hiện tại vẫn giữ ngành cũ/)).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, 'Khoa học máy tính');
    await user.click(within(dialog).getByRole('button', { name: 'Lưu tên mới' }));
    expect(await within(dialog).findByText('Trường đã có ngành này.')).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, 'Công nghệ phần mềm');
    await user.click(within(dialog).getByRole('button', { name: 'Lưu tên mới' }));

    expect(await within(dialog).findByText('Kỹ thuật phần mềm (cũ)')).toBeInTheDocument();
    expect(mockDb.getProfile('u-demo')?.major?.name).toBe('Kỹ thuật phần mềm');
    expect(await optionsOf('hcmute')).not.toContain('Kỹ thuật phần mềm');
    expect(await optionsOf('hcmute')).toContain('Công nghệ phần mềm');
    expect(await optionsOf('hcmute', true)).toContain('Kỹ thuật phần mềm (cũ)');
    expect(await optionsOf('uit')).toContain('Kỹ thuật phần mềm');
  });

  it('AC-F14b-12: xóa ngành có hỏi lại và nói rõ sinh viên cũ giữ ngành', async () => {
    const user = userEvent.setup();
    render(<AdminUniversitiesPage />);
    const dialog = await openMajors(user, /USSH/);
    await user.click(await within(dialog).findByRole('button', { name: 'Xóa ngành Tâm lý học' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Xóa ngành Tâm lý học?' });
    expect(within(confirm).getByText(/Chưa có sinh viên nào học ngành này/)).toBeInTheDocument();
    await user.click(within(confirm).getByRole('button', { name: 'Xóa ngành' }));
    await waitFor(() => expect(within(dialog).queryByText('Tâm lý học')).not.toBeInTheDocument());
  });

  it('AC-F14b-13, 14: form chỉ giữ ngành cũ khi hồ sơ hoặc bài đang dùng đúng ngành đó', () => {
    const list = [{ id: 'a', name: 'Mới' }, { id: 'b', name: 'Cũ', archived: true }];
    expect(selectableMajors(list).map((m) => m.id)).toEqual(['a']);
    expect(selectableMajors(list, 'b').map((m) => m.id)).toEqual(['a', 'b']);
  });
});
