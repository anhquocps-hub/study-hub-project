import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockDb } from '../../../test/mock-db';
import * as membershipApi from '../api/membership-api.mock';
import * as postsApi from '../api/posts-api.mock';
import { PostCard } from '../components/PostCard';
import { MyRequestsView } from '../components/MyRequestsView';
import type { Post, PostInput } from '../model/post-schemas';

const OWNER = 'u-demo';
const MINH = 'u-minh';

// 1 Frontend + owner = 2 chỗ: nhận 1 người là đủ.
const ONE_SEAT: PostInput = {
  type: 'FIND_TEAMMATE',
  content: 'Tìm 1 bạn Frontend cho Expense Tracker',
  tags: [],
  attachmentIds: [],
  mentionIds: [],
  project: {
    projectName: 'Expense Tracker',
    techStack: ['React'],
    roles: [{ role: 'Frontend', count: 1 }],
    levels: [],
    duration: null,
  },
};

const TWO_SEATS: PostInput = { ...ONE_SEAT, project: { ...ONE_SEAT.project!, roles: [{ role: 'Frontend', count: 2 }] } };

async function postAsOwner(input = ONE_SEAT) {
  mockDb.session.start(OWNER);
  return postsApi.createPost(input);
}

/** Thẻ bài giữ state như FeedPage: thay phần recruitment khi JoinAction báo đổi. */
function CardHarness({ initial, viewerId }: { initial: Post; viewerId: string }) {
  const [post, setPost] = useState(initial);
  return (
    <MemoryRouter>
      <PostCard
        post={post}
        currentUser={{ id: viewerId, fullName: 'Người xem', avatarUrl: null }}
        onToggleLike={vi.fn()}
        onCommentCountChange={vi.fn()}
        onRecruitmentChange={(_, recruitment) => setPost((current) => ({ ...current, recruitment }))}
      />
    </MemoryRouter>
  );
}

beforeEach(() => {
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
});

describe('F07 — mock API yêu cầu tham gia', () => {
  it('gửi → chủ bài thấy → chấp nhận lần đầu tạo Space, bài chuyển FULL khi đủ người (BR-F07-09)', async () => {
    const post = await postAsOwner();

    mockDb.session.start(MINH);
    const request = await membershipApi.createJoinRequest(post.id, 'Mình biết React');
    expect(request).toMatchObject({ status: 'PENDING', message: 'Mình biết React', title: 'Expense Tracker' });
    await expect(membershipApi.createJoinRequest(post.id, '')).rejects.toMatchObject({ status: 409 });
    expect((await postsApi.getPost(post.id)).recruitment?.viewer.joinRequestStatus).toBe('PENDING');
    // Người không phải chủ bài không xem được danh sách
    await expect(membershipApi.listJoinRequests(post.id, {})).rejects.toMatchObject({ status: 403 });

    mockDb.session.start(OWNER);
    expect((await postsApi.getPost(post.id)).recruitment?.pendingRequestCount).toBe(1);
    const { items } = await membershipApi.listJoinRequests(post.id, {});
    expect(items.map((item) => item.user.id)).toEqual([MINH]);

    const result = await membershipApi.acceptJoinRequest(request.id);
    expect(result.spaceCreated).toBe(true);
    expect(result.recruitment).toMatchObject({ acceptedCount: 1, status: 'FULL', spaceId: result.spaceId });

    mockDb.session.start(MINH);
    const seen = (await postsApi.getPost(post.id)).recruitment;
    expect(seen?.viewer.isMember).toBe(true);
    expect(seen?.spaceId).toBe(result.spaceId);
  });

  it('người thứ hai vào cùng nhóm, không tạo Space mới', async () => {
    const post = await postAsOwner(TWO_SEATS);
    mockDb.session.start(MINH);
    const first = await membershipApi.createJoinRequest(post.id, '');
    mockDb.session.start('u-lan');
    const second = await membershipApi.createJoinRequest(post.id, '');

    mockDb.session.start(OWNER);
    const a = await membershipApi.acceptJoinRequest(first.id);
    const b = await membershipApi.acceptJoinRequest(second.id);
    expect(b.spaceCreated).toBe(false);
    expect(b.spaceId).toBe(a.spaceId);
    expect(b.recruitment.status).toBe('FULL');
  });

  it('bị từ chối thì không gửi lại được; hủy khi đang chờ thì gửi lại được', async () => {
    const post = await postAsOwner(TWO_SEATS);
    mockDb.session.start(MINH);
    await membershipApi.createJoinRequest(post.id, '');
    await membershipApi.cancelMyJoinRequest(post.id);
    const again = await membershipApi.createJoinRequest(post.id, 'Gửi lại');
    expect(again.status).toBe('PENDING');

    mockDb.session.start(OWNER);
    expect((await membershipApi.rejectJoinRequest(again.id)).status).toBe('REJECTED');

    mockDb.session.start(MINH);
    await expect(membershipApi.createJoinRequest(post.id, '')).rejects.toMatchObject({ status: 409 });
    expect((await membershipApi.listMyJoinRequests({})).items[0].status).toBe('REJECTED');
  });

  it('chủ bài mời → người được mời chấp nhận và trở thành thành viên', async () => {
    const post = await postAsOwner(TWO_SEATS);
    const invitation = await membershipApi.createInvitation(post.id, MINH, 'Vào nhóm mình nhé');
    await expect(membershipApi.createInvitation(post.id, MINH, '')).rejects.toMatchObject({ status: 409 });
    await expect(membershipApi.createInvitation(post.id, OWNER, '')).rejects.toMatchObject({ status: 409 });

    mockDb.session.start(MINH);
    const mine = await membershipApi.listMyInvitations({});
    expect(mine.items).toHaveLength(1);
    expect(mine.items[0]).toMatchObject({ title: 'Expense Tracker', message: 'Vào nhóm mình nhé' });

    const result = await membershipApi.acceptInvitation(invitation.id);
    expect(result.spaceCreated).toBe(true);
    expect((await postsApi.getPost(post.id)).recruitment?.viewer.isMember).toBe(true);
  });
});

describe('F07 — nút tham gia trên thẻ bài', () => {
  it('người xem gửi yêu cầu kèm lời nhắn, thấy "Đang chờ duyệt" và hủy được', async () => {
    const created = await postAsOwner();
    mockDb.session.start(MINH);
    const post = await postsApi.getPost(created.id);
    const user = userEvent.setup();
    render(<CardHarness initial={post} viewerId={MINH} />);

    await user.click(screen.getByRole('button', { name: 'Xin tham gia' }));
    const dialog = screen.getByRole('dialog', { name: 'Xin tham gia Expense Tracker' });
    await user.type(within(dialog).getByRole('textbox'), 'Rảnh tối T3');
    expect(within(dialog).getByText('11/500')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Gửi yêu cầu' }));

    expect(await screen.findByText('Đang chờ duyệt')).toBeInTheDocument();
    expect((await membershipApi.listMyJoinRequests({})).items[0].message).toBe('Rảnh tối T3');

    await user.click(screen.getByRole('button', { name: 'Hủy yêu cầu' }));
    expect(await screen.findByRole('button', { name: 'Xin tham gia' })).toBeInTheDocument();
  });

  it('bị từ chối: nút bị khóa; khách (chưa đăng nhập) không thấy nút', async () => {
    const created = await postAsOwner();
    mockDb.session.start(MINH);
    const request = await membershipApi.createJoinRequest(created.id, '');
    mockDb.session.start(OWNER);
    await membershipApi.rejectJoinRequest(request.id);
    mockDb.session.start(MINH);
    render(<CardHarness initial={await postsApi.getPost(created.id)} viewerId={MINH} />);
    expect(screen.getByRole('button', { name: 'Đã bị từ chối' })).toBeDisabled();
  });

  it('chủ bài mở danh sách, chấp nhận người xin vào: thấy thông báo và nút Vào nhóm', async () => {
    const created = await postAsOwner();
    mockDb.session.start(MINH);
    await membershipApi.createJoinRequest(created.id, 'Mình biết React');
    mockDb.session.start(OWNER);
    const user = userEvent.setup();
    render(<CardHarness initial={await postsApi.getPost(created.id)} viewerId={OWNER} />);

    await user.click(screen.getByRole('button', { name: 'Yêu cầu tham gia (1)' }));
    const dialog = screen.getByRole('dialog', { name: 'Yêu cầu tham gia' });
    expect(await within(dialog).findByText('“Mình biết React”')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: /^Chấp nhận/ }));

    expect(await within(dialog).findByRole('status')).toHaveTextContent('tạo nhóm chat có kênh #general');
    expect(within(dialog).getByRole('link', { name: 'Vào nhóm' })).toHaveAttribute('href', expect.stringMatching(/^\/spaces\//));
    expect(screen.getByText('Đã đủ người')).toBeInTheDocument(); // nhãn trạng thái trên thẻ đổi theo
  });

  it('từ chối có hộp xác nhận', async () => {
    const created = await postAsOwner();
    mockDb.session.start(MINH);
    await membershipApi.createJoinRequest(created.id, '');
    mockDb.session.start(OWNER);
    const user = userEvent.setup();
    render(<CardHarness initial={await postsApi.getPost(created.id)} viewerId={OWNER} />);

    await user.click(screen.getByRole('button', { name: 'Yêu cầu tham gia (1)' }));
    const dialog = screen.getByRole('dialog', { name: 'Yêu cầu tham gia' });
    await user.click(await within(dialog).findByRole('button', { name: /^Từ chối/ }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Từ chối' }));

    await waitFor(() => expect(within(dialog).getByText('Chưa có yêu cầu nào đang chờ.')).toBeInTheDocument());
    await user.click(within(dialog).getByRole('tab', { name: /Đã xử lý/ }));
    expect(within(dialog).getByText('Bị từ chối')).toBeInTheDocument();
  });
});

describe('F07 — trang Lời mời & yêu cầu', () => {
  it('liệt kê lời mời đang chờ; từ chối thì đổi nhãn', async () => {
    const post = await postAsOwner(TWO_SEATS);
    await membershipApi.createInvitation(post.id, MINH, 'Vào nhóm nhé');
    mockDb.session.start(MINH);
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <MyRequestsView />
      </MemoryRouter>,
    );

    const list = await screen.findByRole('list', { name: 'Lời mời nhận được' });
    expect(within(list).getByRole('link', { name: 'Expense Tracker' })).toHaveAttribute('href', `/posts/${post.id}`);
    await user.click(within(list).getByRole('button', { name: 'Từ chối lời mời vào Expense Tracker' }));
    expect(await within(list).findByText('Đã từ chối')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Yêu cầu đã gửi' }));
    expect(await screen.findByText('Bạn chưa gửi yêu cầu tham gia nào.')).toBeInTheDocument();
  });
});
