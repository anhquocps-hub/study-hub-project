import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import { mockModeration } from '../../../test/mock-moderation';
import { ReportButton } from '../components/ReportButton';
import { REPORT_SUCCESS } from '../components/ReportDialog';

function renderButton(target = { type: 'POST' as const, id: 'p-sql', name: 'của Minh Tuấn' }) {
  render(<ReportButton target={target} />);
  return userEvent.setup();
}

describe('ReportDialog', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
    mockDb.session.start('u-admin');
    mockModeration.reset();
  });

  it('AC-F12-01 gửi báo cáo rồi báo cảm ơn; gửi lại cùng bài thì báo đã báo cáo', async () => {
    const user = renderButton();
    await user.click(screen.getByRole('button', { name: 'Báo cáo bài viết của Minh Tuấn' }));
    expect(screen.getByRole('button', { name: 'Gửi báo cáo' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: 'Spam, quảng cáo' }));
    await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(await screen.findByRole('status')).toHaveTextContent(REPORT_SUCCESS);
    expect(mockModeration.reports[0]).toMatchObject({ targetType: 'POST', targetId: 'p-sql', reason: 'SPAM', status: 'PENDING' });

    await user.click(screen.getByRole('button', { name: 'Xong' }));
    await user.click(screen.getByRole('button', { name: 'Báo cáo bài viết của Minh Tuấn' }));
    await user.click(screen.getByRole('radio', { name: 'Lừa đảo' }));
    await user.click(screen.getByRole('button', { name: 'Gửi báo cáo' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Bạn đã báo cáo nội dung này');
  });

  it('AC-F12-02 lý do "Khác" bắt buộc mô tả', async () => {
    const user = renderButton();
    await user.click(screen.getByRole('button', { name: /Báo cáo/ }));
    await user.click(screen.getByRole('radio', { name: 'Khác' }));
    const send = screen.getByRole('button', { name: 'Gửi báo cáo' });
    expect(send).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: /Mô tả/ }), 'Bài đăng lại nội dung của người khác');
    expect(send).toBeEnabled();
  });
});
