import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import { CreateCommunityDialog } from '../components/CreateCommunityDialog';

function renderDialog() {
  const onClose = vi.fn();
  render(
    <MemoryRouter initialEntries={['/communities']}>
      <Routes>
        <Route path="/communities" element={<CreateCommunityDialog onClose={onClose} />} />
        <Route path="/communities/:id" element={<p>Trang cộng đồng mới</p>} />
      </Routes>
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), onClose };
}

beforeEach(() => {
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start('u-demo');
});

describe('Tạo cộng đồng', () => {
  it('báo lỗi ngay ở ô: tên quá ngắn, cộng đồng môn học thiếu mã môn', async () => {
    const { user } = renderDialog();
    const dialog = await screen.findByRole('dialog', { name: 'Tạo cộng đồng' });
    await user.type(within(dialog).getByLabelText(/Tên cộng đồng/), 'AB');
    await user.click(within(dialog).getByRole('radio', { name: /Môn học/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Tạo cộng đồng' }));
    expect(within(dialog).getByText('Tên cộng đồng cần ít nhất 3 ký tự.')).toBeInTheDocument();
    expect(within(dialog).getByText('Nhập mã môn, ví dụ IT204.')).toBeInTheDocument();
  });

  it('cộng đồng sở thích: tạo xong vào thẳng cộng đồng mới', async () => {
    const { user, onClose } = renderDialog();
    const dialog = await screen.findByRole('dialog', { name: 'Tạo cộng đồng' });
    expect(within(dialog).queryByRole('combobox', { name: /^Trường/ })).toBeNull();
    await user.type(within(dialog).getByLabelText(/Tên cộng đồng/), 'CLB Cờ vua');
    await user.click(within(dialog).getByRole('button', { name: 'Tạo cộng đồng' }));
    expect(await screen.findByText('Trang cộng đồng mới')).toBeInTheDocument();
    expect(onClose).toHaveBeenCalled();
  });
});
