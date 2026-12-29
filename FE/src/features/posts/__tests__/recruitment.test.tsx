import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { choosePostType } from '../../../test/post-form';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MOCK_MAJORS, mockDb } from '../../../test/mock-db';
import * as postsApi from '../api/posts-api.mock';
import { PostCard } from '../components/PostCard';
import { PostFormModal } from '../components/PostFormModal';
import type { PostInput } from '../model/post-schemas';

const AUTHOR = { fullName: 'Sinh viên Demo', avatarUrl: null, university: 'HCMUTE', universityName: 'ĐH Sư phạm Kỹ thuật TP.HCM' };
const DEMO = 'u-demo';

const TEAMMATE: PostInput = {
  type: 'FIND_TEAMMATE',
  content: 'Tìm thêm bạn làm đồ án Expense Tracker',
  tags: [],
  attachmentIds: [],
  mentionIds: [],
  project: {
    projectName: 'Expense Tracker',
    techStack: ['React', '.NET'],
    roles: [
      { role: 'Frontend', count: 1 },
      { role: 'Backend', count: 2 },
    ],
    levels: ['BEGINNER'],
    duration: '2 tháng',
  },
};

function renderForm() {
  const onSubmit = vi.fn<(input: PostInput) => Promise<void>>().mockResolvedValue(undefined);
  render(<PostFormModal post={null} author={AUTHOR} onSubmit={onSubmit} onClose={() => {}} />);
  return { onSubmit, user: userEvent.setup() };
}

beforeEach(() => {
  vi.spyOn(mockDb, 'delay').mockResolvedValue(undefined);
  mockDb.session.start(DEMO);
});

describe('F05 — mock API bài tuyển', () => {
  it('Find Teammate: số chỗ = tổng số người các vai trò, bắt đầu ở trạng thái đang tuyển (BR-F05-02)', async () => {
    const post = await postsApi.createPost(TEAMMATE);
    expect(post.recruitment).toMatchObject({ kind: 'PROJECT', status: 'RECRUITING', maxMembers: 3, acceptedCount: 0 });
    expect(post.recruitment?.viewer.isOwner).toBe(true);
  });

  it('owner ngừng tuyển rồi mở lại; người khác không được đổi (BR-F05-05)', async () => {
    const post = await postsApi.createPost(TEAMMATE);
    expect((await postsApi.closeRecruitment(post.id)).status).toBe('CLOSED');
    await expect(postsApi.closeRecruitment(post.id)).rejects.toMatchObject({ status: 409 });
    expect((await postsApi.reopenRecruitment(post.id)).status).toBe('RECRUITING');

    mockDb.session.start('u-minh');
    await expect(postsApi.closeRecruitment(post.id)).rejects.toMatchObject({ status: 403 });
    expect((await postsApi.getPost(post.id)).recruitment?.viewer.isOwner).toBe(false);
  });

  it('Find Study Group: lấy tên trường/môn từ danh mục', async () => {
    const post = await postsApi.createPost({
      type: 'FIND_STUDY_GROUP',
      content: 'Lập nhóm ôn giữa kỳ Cơ sở dữ liệu',
      tags: [],
      attachmentIds: [],
      mentionIds: [],
      studyGroup: {
        universityId: 'hcmute',
        majorId: 'se',
        subjectId: 'it204',
        newSubjectName: null,
        academicYear: '2026-2027',
        semester: 'HK1',
        classBased: false,
        teacher: null,
        classCode: null,
        goal: null,
        schedule: null,
        learningMode: 'ONLINE',
        maxMembers: 4,
      },
    });
    expect(post.recruitment?.studyGroup).toMatchObject({ subjectName: 'Cơ sở dữ liệu', majorName: 'Kỹ thuật phần mềm' });
    expect(post.recruitment?.maxMembers).toBe(4);
  });
});

describe('F05 — thẻ bài tuyển', () => {
  it('hiện vai trò × số người, tiến độ tính cả owner và nút ngừng tuyển cho chủ bài', async () => {
    const post = await postsApi.createPost(TEAMMATE);
    const onRecruitmentAction = vi.fn().mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <PostCard
          post={post}
          currentUser={{ id: DEMO, fullName: 'Demo', avatarUrl: null }}
          onToggleLike={vi.fn()}
          onCommentCountChange={vi.fn()}
          onRecruitmentAction={onRecruitmentAction}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Frontend × 1, Backend × 2')).toBeInTheDocument();
    expect(screen.getByText('1/4 thành viên')).toBeInTheDocument(); // BR-F05-12

    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Tùy chọn bài viết' }));
    await user.click(screen.getByRole('menuitem', { name: 'Ngừng tuyển' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Ngừng tuyển' }));
    expect(onRecruitmentAction).toHaveBeenCalledWith(post, 'close');
  });

  it('bài đã đóng hiện nhãn "Đã đóng"; người khác không thấy nút đổi trạng thái', async () => {
    const created = await postsApi.createPost(TEAMMATE);
    const recruitment = await postsApi.closeRecruitment(created.id);
    render(
      <MemoryRouter>
        <PostCard
          post={{ ...created, recruitment }}
          currentUser={{ id: 'u-minh', fullName: 'Minh', avatarUrl: null }}
          onToggleLike={vi.fn()}
          onCommentCountChange={vi.fn()}
          onRecruitmentAction={vi.fn()}
        />
      </MemoryRouter>,
    );
    expect(screen.getByText('Đã đóng')).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Tùy chọn bài viết' }));
    expect(screen.getByRole('menuitem', { name: 'Báo cáo bài viết' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /tuyển|Sửa|Xóa/ })).not.toBeInTheDocument();
  });
});

describe('F05 — form đăng bài tuyển', () => {
  it('Find Teammate: nhập tech stack, vai trò rồi gửi đúng body', async () => {
    const { onSubmit, user } = renderForm();
    await user.type(screen.getByLabelText('Nội dung bài viết'), 'Tìm thêm bạn làm đồ án Expense Tracker');
    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    expect(await screen.findByText('Tên project cần từ 3 đến 100 ký tự.')).toBeInTheDocument();
    expect(screen.getByText('Cần ít nhất 1 công nghệ.')).toBeInTheDocument();

    await user.type(screen.getByLabelText(/Tên project/), 'Expense Tracker');
    await user.type(screen.getByLabelText('Thêm công nghệ'), 'React{Enter}.NET{Enter}');
    await user.type(screen.getByLabelText('Vai trò 1'), 'Frontend');
    await user.click(screen.getByRole('button', { name: '+ Thêm vai trò' }));
    await user.type(screen.getByLabelText('Vai trò 2'), 'Backend');
    await user.clear(screen.getByLabelText('Số người cho vai trò 2'));
    await user.type(screen.getByLabelText('Số người cho vai trò 2'), '2');
    expect(screen.getByText('Tổng: 3 người')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Beginner' }));
    await user.click(screen.getByRole('button', { name: 'Đăng' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0]).toMatchObject({
      type: 'FIND_TEAMMATE',
      project: {
        projectName: 'Expense Tracker',
        techStack: ['React', '.NET'],
        roles: [
          { role: 'Frontend', count: 1 },
          { role: 'Backend', count: 2 },
        ],
        levels: ['BEGINNER'],
        duration: null,
      },
    });
    expect(onSubmit.mock.calls[0][0]).not.toHaveProperty('studyGroup');
  });

  it('bài nhóm học mới điền sẵn trường và ngành theo hồ sơ, kèm danh sách môn', async () => {
    const { user } = renderForm();
    await choosePostType(user, 'FIND_STUDY_GROUP');
    expect(await screen.findByRole('option', { name: 'IT204 – Cơ sở dữ liệu' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /^Trường/ })).toHaveValue('hcmute');
    expect(screen.getByRole('combobox', { name: /Ngành/ })).toHaveValue('se');
  });

  it('AC-F14b-14: người đang ở ngành cũ thì ô ngành để trống, danh sách không có ngành cũ', async () => {
    const major = MOCK_MAJORS.hcmute.find((m) => m.id === 'se')!;
    major.archived = true;
    try {
      const { user } = renderForm();
      await choosePostType(user, 'FIND_STUDY_GROUP');
      const select = await screen.findByRole('combobox', { name: /Ngành/ });
      await within(select).findByRole('option', { name: 'Khoa học máy tính' });
      expect(screen.getByRole('combobox', { name: /^Trường/ })).toHaveValue('hcmute');
      await waitFor(() => expect(select).toHaveValue(''));
      expect(within(select).queryByRole('option', { name: /Kỹ thuật phần mềm/ })).not.toBeInTheDocument();
    } finally {
      delete major.archived;
    }
  });

  it('Find Study Group: nhóm theo lớp bắt buộc giảng viên + mã lớp; không theo lớp thì bỏ (BR-F05-10)', async () => {
    const { onSubmit, user } = renderForm();
    await choosePostType(user, 'FIND_STUDY_GROUP');
    await user.type(screen.getByLabelText('Nội dung bài viết'), 'Lập nhóm ôn giữa kỳ Cơ sở dữ liệu');
    await user.selectOptions(screen.getByLabelText(/^Trường/), 'hcmute');
    await waitFor(() => expect(screen.getByRole('option', { name: 'Kỹ thuật phần mềm' })).toBeInTheDocument());
    await user.selectOptions(screen.getByLabelText(/^Ngành/), 'se');
    await waitFor(() => expect(screen.getByRole('option', { name: 'IT204 – Cơ sở dữ liệu' })).toBeInTheDocument());
    await user.selectOptions(screen.getByLabelText(/^Môn học/), 'it204');

    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    expect(await screen.findByText('Nhập tên giảng viên.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.click(screen.getByRole('checkbox', { name: /Nhóm theo lớp học phần/ }));
    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].studyGroup).toMatchObject({
      universityId: 'hcmute',
      majorId: 'se',
      subjectId: 'it204',
      newSubjectName: null,
      classBased: false,
      teacher: null,
      classCode: null,
    });
  });
});

describe('Gắn thẻ trên thẻ bài', () => {
  it('"@Tên" của người được gắn thẻ là liên kết tới trang cá nhân', async () => {
    const post = await postsApi.createPost({
      type: 'GENERAL',
      content: 'Cảm ơn @Trần Thị Nga đã chia sẻ tài liệu',
      tags: [],
      attachmentIds: [],
      mentionIds: ['u-tran-thi-nga'],
    });
    render(
      <MemoryRouter>
        <PostCard post={post} currentUser={null} onToggleLike={vi.fn()} onCommentCountChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: '@Trần Thị Nga' })).toHaveAttribute('href', '/users/u-tran-thi-nga');
  });
});
