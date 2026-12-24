import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import * as commentsMock from '../api/comments-api.mock';
import { CommentSection } from '../components/CommentSection';

const POST_ID = 'post-expense-tracker'; // tác giả: Yến Nhi (u-khac); seed c-1 (Bảo), c-2 (Mai)
const AUTHOR = { id: 'u-khac', fullName: 'Lê Hoàng Yến Nhi', avatarUrl: null };
const DEMO = { id: 'u-demo', fullName: 'Sinh viên Demo', avatarUrl: null };

function renderSection(viewer: typeof AUTHOR) {
  mockDb.session.start(viewer.id);
  render(
    <MemoryRouter>
      <CommentSection postId={POST_ID} currentUser={viewer} postAuthorId={AUTHOR.id} onCountChange={vi.fn()} />
    </MemoryRouter>,
  );
  return userEvent.setup();
}

/** Thêm bình luận gốc để đủ 4 bình luận (seed có 2). */
async function addComments(...texts: string[]) {
  mockDb.session.start(DEMO.id);
  for (const content of texts) await commentsMock.createComment(POST_ID, { content, parentId: null });
}

const pinnedGroup = () => screen.queryByRole('group', { name: /Bình luận đã ghim/ });
const commentOf = (text: string) => screen.getByText(text).closest('article') as HTMLElement;

describe('Ghim bình luận', () => {
  beforeEach(() => {
    vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  });

  it('tác giả bài ghim tối đa 3 bình luận; đủ 3 thì ẩn nút Ghim và có hướng dẫn', async () => {
    await addComments('Bình luận A', 'Bình luận B');
    const user = renderSection(AUTHOR);
    await screen.findByText('Bình luận A');
    expect(pinnedGroup()).not.toBeInTheDocument();

    for (const text of ['Bình luận A', 'Bình luận B']) {
      await user.click(within(commentOf(text)).getByRole('button', { name: /^Ghim bình luận/ }));
      await waitFor(() => expect(within(pinnedGroup()!).getByText(text)).toBeInTheDocument());
    }
    // Focus theo bình luận vừa ghim (nó đã đổi chỗ)
    expect(within(commentOf('Bình luận B')).getByRole('button', { name: /^Bỏ ghim/ })).toHaveFocus();
    expect(pinnedGroup()).toHaveTextContent('2/3');

    const list = screen.getByLabelText('Danh sách bình luận');
    const third = within(list).getAllByRole('article')[0];
    await user.click(within(third).getByRole('button', { name: /^Ghim bình luận/ }));
    await waitFor(() => expect(pinnedGroup()).toHaveTextContent('3/3 · bỏ ghim một bình luận để ghim bình luận khác'));

    // Đủ 3: bình luận còn lại không có nút Ghim; ghim không bị lặp ở danh sách thường
    const rest = within(screen.getByLabelText('Danh sách bình luận')).getAllByRole('article');
    expect(rest).toHaveLength(1);
    expect(within(rest[0]).queryByRole('button', { name: /^Ghim/ })).not.toBeInTheDocument();

    // Bỏ ghim: trở lại danh sách thường, nút Ghim hiện lại
    await user.click(within(commentOf('Bình luận A')).getByRole('button', { name: /^Bỏ ghim/ }));
    await waitFor(() => expect(within(pinnedGroup()!).queryByText('Bình luận A')).not.toBeInTheDocument());
    expect(within(screen.getByLabelText('Danh sách bình luận')).getByText('Bình luận A')).toBeInTheDocument();
    // Còn 2 ghim: cả 2 bình luận thường đều có lại nút Ghim
    const normal = within(screen.getByLabelText('Danh sách bình luận')).getAllByRole('article');
    expect(normal).toHaveLength(2);
    for (const item of normal) expect(within(item).getByRole('button', { name: /^Ghim bình luận/ })).toBeInTheDocument();
    expect(pinnedGroup()).toHaveTextContent('2/3');
  });

  it('người khác thấy nhóm đã ghim nhưng không có nút Ghim / Bỏ ghim hay số ghim', async () => {
    await addComments('Bình luận A');
    mockDb.session.start(AUTHOR.id);
    const [first] = (await commentsMock.listComments(POST_ID)).items;
    await commentsMock.setCommentPinned(first.id, true);

    renderSection(DEMO);
    const group = await screen.findByRole('group', { name: /Bình luận đã ghim/ });
    expect(within(group).getByText(first.content)).toBeInTheDocument();
    expect(group).not.toHaveTextContent('/3');
    expect(screen.queryByRole('button', { name: /Ghim bình luận|Bỏ ghim/ })).not.toBeInTheDocument();
  });

  it('ghim thứ 4 (vd. tab khác vừa ghim) báo lỗi rõ ràng', async () => {
    await addComments('A', 'B');
    mockDb.session.start(AUTHOR.id);
    const roots = (await commentsMock.listComments(POST_ID)).items;
    for (const c of roots.slice(0, 3)) await commentsMock.setCommentPinned(c.id, true);
    await expect(commentsMock.setCommentPinned(roots[3].id, true)).rejects.toMatchObject({ status: 409 });
    mockDb.session.start(DEMO.id);
    await expect(commentsMock.setCommentPinned(roots[0].id, false)).rejects.toMatchObject({ status: 403 });
  });
});
