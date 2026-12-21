import { request } from '../../../services/http-client';
import { appendPageQuery, pageSchema, type Page, type PageQuery } from '../../../shared/lib/pagination';
import { z } from 'zod';
import { mentionCandidateSchema, postSchema, type MentionCandidate, type Post, type PostInput } from '../model/post-schemas';
import { recruitmentSchema, type Recruitment } from '../model/recruitment-schemas';

export interface PostQuery extends PageQuery {
  /** Lọc theo tên môn học hoặc mã học phần; rỗng = tất cả. */
  subject?: string;
  /** Chỉ bài của người này (vd bài tuyển của mình để mời bạn). */
  authorId?: string;
}

const postPageSchema = pageSchema(postSchema);

/** GET /posts?subject=&cursor=&limit= → { items, nextCursor }, mới nhất trước. */
export async function listPosts(query: PostQuery = {}, signal?: AbortSignal): Promise<Page<Post>> {
  const params = new URLSearchParams();
  if (query.subject) params.set('subject', query.subject);
  if (query.authorId) params.set('authorId', query.authorId);
  appendPageQuery(params, query);
  const search = params.size ? `?${params}` : '';
  return postPageSchema.parse(await request(`/posts${search}`, { signal }));
}

export async function getPost(postId: string, signal?: AbortSignal): Promise<Post> {
  return postSchema.parse(await request(`/posts/${encodeURIComponent(postId)}`, { signal }));
}

export async function createPost(input: PostInput): Promise<Post> {
  return postSchema.parse(await request('/posts', { method: 'POST', body: JSON.stringify(input) }));
}

/**
 * Sửa bài: phần chung qua PATCH /posts/:id; bài tuyển gửi thêm PATCH /posts/:id/recruitment.
 * Loại bài và phần "tìm project" không đổi được sau khi tạo (BR-F04-07).
 */
export async function updatePost(postId: string, input: PostInput): Promise<Post> {
  const id = encodeURIComponent(postId);
  const { content, tags, attachmentIds, mentionIds, project, studyGroup } = input;
  let data = await request(`/posts/${id}`, { method: 'PATCH', body: JSON.stringify({ content, tags, attachmentIds, mentionIds }) });
  if (project || studyGroup) {
    const body = project ? { project } : { studyGroup };
    data = await request(`/posts/${id}/recruitment`, { method: 'PATCH', body: JSON.stringify(body) });
  }
  return postSchema.parse(data);
}

export async function deletePost(postId: string): Promise<void> {
  await request(`/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' });
}

/** Bật/tắt thích; BE trả về bài viết sau khi cập nhật. */
export async function toggleLike(postId: string): Promise<Post> {
  return postSchema.parse(await request(`/posts/${encodeURIComponent(postId)}/like`, { method: 'POST' }));
}

/** Owner ngừng tuyển (BR-F05-05). */
export async function closeRecruitment(postId: string): Promise<Recruitment> {
  return recruitmentSchema.parse(await request(`/posts/${encodeURIComponent(postId)}/recruitment/close`, { method: 'POST' }));
}

/** Owner mở lại tuyển; nhóm đã đủ người thì BE trả 409. */
export async function reopenRecruitment(postId: string): Promise<Recruitment> {
  return recruitmentSchema.parse(await request(`/posts/${encodeURIComponent(postId)}/recruitment/reopen`, { method: 'POST' }));
}

/** Gợi ý người để gắn thẻ khi gõ @ (không gồm chính mình). */
export async function searchMentionUsers(q: string, signal?: AbortSignal): Promise<MentionCandidate[]> {
  const params = new URLSearchParams({ q, limit: '6' });
  return z.array(mentionCandidateSchema).parse(await request(`/users/search?${params}`, { signal }));
}
