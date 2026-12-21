import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../features/auth';
import { mockDb } from '../../test/mock-db';
import { AdminLayout } from './AdminLayout';
import { NAV_ID } from './nav-shell';

function renderShell() {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={['/admin/users']}>
        <Routes>
          <Route element={<AdminLayout />}>
            <Route path="/admin/users" element={<p>Nội dung</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
}

describe('Khung điều hướng', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-admin');
  });

  afterEach(() => localStorage.clear());

  it('thu gọn rồi mở rộng thanh trái, và ghi nhớ lựa chọn', async () => {
    const user = userEvent.setup();
    const { container, unmount } = renderShell();
    const frame = () => container.querySelector('[data-nav-collapsed]');

    await user.click(await screen.findByRole('button', { name: 'Thu gọn thanh điều hướng' }));
    expect(frame()).toHaveAttribute('data-nav-collapsed', 'true');
    // Khi thu gọn, chữ vẫn còn cho trình đọc màn hình và có tooltip
    expect(screen.getByRole('link', { name: /Về giao diện sinh viên/ })).toHaveAttribute('title', 'Về giao diện sinh viên');

    unmount();
    renderShell();
    const expand = await screen.findByRole('button', { name: 'Mở rộng thanh điều hướng' });
    expect(expand).toHaveAttribute('aria-expanded', 'false');
    await user.click(expand);
    expect(screen.getByRole('button', { name: 'Thu gọn thanh điều hướng' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('nút menu mở drawer, Esc đóng và trả focus về nút menu', async () => {
    const user = userEvent.setup();
    const { container } = renderShell();
    const menu = await screen.findByRole('button', { name: 'Mở menu điều hướng' });
    expect(menu).toHaveAttribute('aria-controls', NAV_ID);

    await user.click(menu);
    expect(menu).toHaveAttribute('aria-expanded', 'true');
    expect(container.querySelector(`#${NAV_ID}`)).toContainElement(document.activeElement as HTMLElement);

    await user.keyboard('{Escape}');
    expect(menu).toHaveAttribute('aria-expanded', 'false');
    expect(menu).toHaveFocus();
  });
});
