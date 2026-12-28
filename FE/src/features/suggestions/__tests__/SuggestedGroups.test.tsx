import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../services/http-client';
import { suggestionsApi } from '../api';
import { SuggestedGroups } from '../components/SuggestedGroups';
import type { SuggestedGroup, SuggestedGroupsResult } from '../model/suggestion-schemas';

const item = (n: number, extra: Partial<SuggestedGroup> = {}): SuggestedGroup => ({
  group: {
    id: `r${n}`, postId: `p${n}`, spaceId: null, name: `Nhóm ${n}`, kind: 'PROJECT', status: 'RECRUITING',
    memberCount: 1, maxMembers: 4, subject: null, university: 'HCMUTE', lookingFor: [], isMember: false,
  },
  score: 83,
  fit: 'HIGH',
  reasons: [{ type: 'LEVEL' }],
  ...extra,
});

function renderWith(...results: (SuggestedGroupsResult | Error)[]) {
  const spy = vi.spyOn(suggestionsApi, 'suggestedGroups');
  for (const result of results) {
    if (result instanceof Error) spy.mockRejectedValueOnce(result);
    else spy.mockResolvedValueOnce(result);
  }
  const { container } = render(<SuggestedGroups />, { wrapper: MemoryRouter });
  return { user: userEvent.setup(), container };
}

describe('SuggestedGroups (F16)', () => {
  it('hiện nhãn, đủ các lý do, liên kết tới bài tuyển và không hiện điểm số', async () => {
    renderWith({
      items: [
        item(1, {
          reasons: [
            { type: 'SKILLS', matched: ['React', 'Docker', 'PostgreSQL'], total: 4 },
            { type: 'LEVEL' },
            { type: 'UNIVERSITY', name: 'HCMUTE' },
          ],
        }),
        item(2, { fit: 'MEDIUM', reasons: [{ type: 'SUBJECT', name: 'Cơ sở dữ liệu' }] }),
      ],
      missing: [],
    });
    expect(await screen.findByRole('link', { name: 'Nhóm 1' })).toHaveAttribute('href', '/posts/p1');
    const [first, second] = screen.getAllByRole('list', { name: 'Lý do gợi ý' });
    expect(within(first).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Khớp 3/4 kỹ năng: React, Docker, PostgreSQL',
      'Trình độ phù hợp',
      'Cùng trường HCMUTE',
    ]);
    expect(second).toHaveTextContent('Cùng môn Cơ sở dữ liệu');
    expect(screen.getByText('Rất phù hợp')).toBeInTheDocument();
    expect(screen.getByText('Phù hợp')).toBeInTheDocument();
    expect(screen.queryByText(/83/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xem thêm' })).not.toBeInTheDocument();
  });

  it('hiện 3 thẻ, "Xem thêm" mở đủ 6 rồi thu gọn lại được', async () => {
    const { user } = renderWith({ items: [1, 2, 3, 4, 5, 6].map((n) => item(n)), missing: [] });
    expect(await screen.findAllByRole('link')).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: 'Xem thêm' }));
    expect(screen.getAllByRole('link')).toHaveLength(6);
    await user.click(screen.getByRole('button', { name: 'Thu gọn' }));
    expect(screen.getAllByRole('link')).toHaveLength(3);
  });

  it('AC-F16-10: hồ sơ trống thì mời bổ sung đúng phần thiếu, kèm liên kết tới chỗ sửa', async () => {
    renderWith({ items: [], missing: ['SKILLS', 'SUBJECTS'] });
    expect(await screen.findByText(/Thêm kỹ năng và môn đang học vào hồ sơ/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Thêm kỹ năng' })).toHaveAttribute('href', '/profile/edit');
    expect(screen.getByRole('link', { name: 'Chọn môn đang học' })).toHaveAttribute('href', '/onboarding');
  });

  it('chỉ thiếu môn học thì chỉ mời chọn môn', async () => {
    renderWith({ items: [], missing: ['SUBJECTS'] });
    expect(await screen.findByRole('link', { name: 'Chọn môn đang học' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Thêm kỹ năng' })).not.toBeInTheDocument();
  });

  it('hồ sơ đủ mà không có nhóm hợp thì ẩn cả mục', async () => {
    const { container } = renderWith({ items: [], missing: [] });
    expect(screen.getByRole('status', { name: 'Đang tải gợi ý' })).toBeInTheDocument();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('AC-F16-11: lỗi thì báo gọn, bấm "Thử lại" tải lại được', async () => {
    const { user } = renderWith(new ApiError(500, 'Máy chủ gặp lỗi.'), { items: [item(1)], missing: [] });
    expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được gợi ý. Máy chủ gặp lỗi.');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('link', { name: 'Nhóm 1' })).toBeInTheDocument();
  });
});
