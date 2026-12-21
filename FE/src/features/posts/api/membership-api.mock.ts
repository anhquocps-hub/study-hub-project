// Mock F07, cùng chữ ký với membership-api.ts. Luật giống BE (specs/F07-join-request-space).
import { ApiError } from '../../../services/http-client';
import type { Page, PageQuery } from '../../../shared/lib/pagination';
import { mockDb } from '../../../test/mock-db';
import type { Invitation, JoinRequest, MembershipResult } from '../model/membership-schemas';
import type { Post } from '../model/post-schemas';
import type { InvitationStatus, JoinRequestStatus } from '../model/recruitment-schemas';
import { membershipStore, personOf, recruitmentForViewer, type MembershipData } from './membership-mock-store';
import { findPost, mockStore, nowIso, paginate, requireSession } from './posts-mock-store';

const DEFAULT_LIMIT = 20;
const conflict = (message: string) => new ApiError(409, message);

function recruitmentPost(posts: Post[], postId: string) {
  const post = findPost(posts, postId);
  if (!post.recruitment) throw new ApiError(404, 'Bài viết này không có thông tin tuyển.');
  return post as Post & { recruitment: NonNullable<Post['recruitment']> };
}

function postOfRecruitment(posts: Post[], recruitmentId: string) {
  const post = posts.find((item) => item.recruitment?.id === recruitmentId);
  if (!post?.recruitment) throw new ApiError(404, 'Bài viết không tồn tại hoặc đã bị xóa.');
  return post as Post & { recruitment: NonNullable<Post['recruitment']> };
}

/** BR-F07-09: nhận thành viên, tạo Space ở lần đầu, cập nhật số người và trạng thái. */
function addMember(post: Post & { recruitment: NonNullable<Post['recruitment']> }, userId: string, data: MembershipData) {
  const r = post.recruitment;
  if (r.status !== 'RECRUITING') throw conflict('Bài đăng không còn tuyển thành viên.');
  const members = data.members[r.id] ?? [];
  if (members.includes(userId)) throw conflict('Bạn đã là thành viên của nhóm.');
  if (r.acceptedCount >= r.maxMembers) throw conflict('Nhóm đã đủ người.');
  const spaceCreated = !data.spaces[r.id];
  if (spaceCreated) data.spaces[r.id] = `space-${r.id}`;
  data.members[r.id] = [...members, userId];
  r.acceptedCount += 1;
  r.spaceId = data.spaces[r.id];
  if (r.acceptedCount >= r.maxMembers) r.status = 'FULL';
  return { spaceId: data.spaces[r.id], spaceCreated };
}

/** Giống `spaceNameFor` của BE: tên project, "Môn · Lớp" hoặc "Nhóm học Môn". */
function titleOf(r: NonNullable<Post['recruitment']>) {
  if (r.project) return r.project.projectName;
  if (r.studyGroup?.classCode) return `${r.studyGroup.subjectName} · ${r.studyGroup.classCode}`;
  return `Nhóm học ${r.studyGroup?.subjectName ?? ''}`.trim();
}

const pageOf = <T extends { createdAt: string; id: string }>(items: T[], query: PageQuery): Page<T> =>
  paginate(items, 'desc', query.cursor, query.limit ?? DEFAULT_LIMIT);

export async function createJoinRequest(postId: string, message: string): Promise<JoinRequest> {
  await mockDb.delay(250);
  const userId = requireSession();
  const { posts } = mockStore.load();
  const post = recruitmentPost(posts, postId);
  const data = membershipStore.load();
  const viewer = recruitmentForViewer(post, userId, data)!.viewer;
  if (viewer.isOwner) throw new ApiError(403, 'Bạn là chủ bài đăng này.');
  if (viewer.isMember) throw conflict('Bạn đã là thành viên của nhóm.');
  if (post.recruitment.status !== 'RECRUITING') throw conflict('Bài đăng không còn tuyển thành viên.');
  if (viewer.joinRequestStatus === 'PENDING') throw conflict('Bạn đã gửi yêu cầu, vui lòng chờ duyệt.');
  if (viewer.joinRequestStatus === 'REJECTED') throw conflict('Yêu cầu trước của bạn đã bị từ chối.');

  const existing = data.requests.find((item) => item.recruitmentId === post.recruitment.id && item.user.id === userId);
  const request: JoinRequest = {
    id: existing?.id ?? crypto.randomUUID(),
    postId,
    recruitmentId: post.recruitment.id,
    title: titleOf(post.recruitment),
    user: personOf(userId),
    message: message.trim(),
    status: 'PENDING',
    createdAt: nowIso(),
    decidedAt: null,
  };
  data.requests = [request, ...data.requests.filter((item) => item.id !== request.id)];
  membershipStore.save(data);
  return request;
}

export async function cancelMyJoinRequest(postId: string): Promise<void> {
  await mockDb.delay(200);
  const userId = requireSession();
  const post = recruitmentPost(mockStore.load().posts, postId);
  const data = membershipStore.load();
  const request = data.requests.find((item) => item.recruitmentId === post.recruitment.id && item.user.id === userId);
  if (!request) throw new ApiError(404, 'Không tìm thấy yêu cầu tham gia.');
  if (request.status !== 'PENDING') throw conflict('Chỉ hủy được yêu cầu đang chờ duyệt.');
  request.status = 'CANCELLED';
  membershipStore.save(data);
}

export async function listJoinRequests(
  postId: string,
  query: PageQuery & { status?: JoinRequestStatus } = {},
  signal?: AbortSignal,
): Promise<Page<JoinRequest>> {
  await mockDb.delay(250);
  signal?.throwIfAborted();
  const userId = requireSession();
  const post = recruitmentPost(mockStore.load().posts, postId);
  if (post.author.id !== userId) throw new ApiError(403, 'Chỉ chủ bài mới xem được danh sách yêu cầu.');
  const items = membershipStore
    .load()
    .requests.filter((item) => item.recruitmentId === post.recruitment.id && (!query.status || item.status === query.status));
  return pageOf(items, query);
}

export async function listMyJoinRequests(query: PageQuery & { status?: JoinRequestStatus } = {}, signal?: AbortSignal) {
  await mockDb.delay(250);
  signal?.throwIfAborted();
  const userId = requireSession();
  const items = membershipStore
    .load()
    .requests.filter((item) => item.user.id === userId && (!query.status || item.status === query.status));
  return pageOf(items, query);
}

function pendingRequestForOwner(data: MembershipData, posts: Post[], requestId: string, userId: string) {
  const request = data.requests.find((item) => item.id === requestId);
  if (!request) throw new ApiError(404, 'Không tìm thấy yêu cầu tham gia.');
  const post = postOfRecruitment(posts, request.recruitmentId);
  if (post.author.id !== userId) throw new ApiError(403, 'Chỉ chủ bài mới duyệt được yêu cầu.');
  if (request.status !== 'PENDING') throw conflict('Yêu cầu này đã được xử lý.');
  return { request, post };
}

export async function acceptJoinRequest(requestId: string): Promise<MembershipResult> {
  await mockDb.delay(300);
  const userId = requireSession();
  const store = mockStore.load();
  const data = membershipStore.load();
  const { request, post } = pendingRequestForOwner(data, store.posts, requestId, userId);
  const added = addMember(post, request.user.id, data);
  request.status = 'ACCEPTED';
  request.decidedAt = nowIso();
  mockStore.save(store);
  membershipStore.save(data);
  return { ...added, recruitment: recruitmentForViewer(post, userId, data)!, joinRequest: request };
}

export async function rejectJoinRequest(requestId: string): Promise<JoinRequest> {
  await mockDb.delay(250);
  const userId = requireSession();
  const data = membershipStore.load();
  const { request } = pendingRequestForOwner(data, mockStore.load().posts, requestId, userId);
  request.status = 'REJECTED';
  request.decidedAt = nowIso();
  membershipStore.save(data);
  return request;
}

export async function createInvitation(postId: string, inviteeId: string, message: string): Promise<Invitation> {
  await mockDb.delay(250);
  const userId = requireSession();
  const post = recruitmentPost(mockStore.load().posts, postId);
  const data = membershipStore.load();
  if (post.author.id !== userId) throw new ApiError(403, 'Chỉ chủ bài mới mời được.');
  if (post.recruitment.status !== 'RECRUITING') throw conflict('Bài đăng không còn tuyển thành viên.');
  if (inviteeId === userId) throw conflict('Bạn không thể tự mời chính mình.');
  if ((data.members[post.recruitment.id] ?? []).includes(inviteeId)) throw conflict('Người này đã là thành viên của nhóm.');
  const r = post.recruitment;
  if (data.requests.some((item) => item.recruitmentId === r.id && item.user.id === inviteeId && item.status === 'PENDING')) {
    throw conflict('Người này đang xin tham gia bài của bạn. Hãy chấp nhận yêu cầu đó.');
  }
  const existing = data.invitations.find((item) => item.recruitmentId === r.id && item.invitee.id === inviteeId);
  if (existing?.status === 'PENDING') throw conflict('Bạn đã mời người này rồi.');
  const invitation: Invitation = {
    id: existing?.id ?? crypto.randomUUID(),
    postId,
    recruitmentId: r.id,
    title: titleOf(r),
    inviter: personOf(userId, post.author),
    invitee: personOf(inviteeId),
    message: message.trim(),
    status: 'PENDING',
    createdAt: nowIso(),
    respondedAt: null,
  };
  data.invitations = [invitation, ...data.invitations.filter((item) => item.id !== invitation.id)];
  membershipStore.save(data);
  return invitation;
}

function pendingInvitation(data: MembershipData, posts: Post[], invitationId: string, userId: string, as: 'owner' | 'invitee') {
  const invitation = data.invitations.find((item) => item.id === invitationId);
  const post = invitation && posts.find((item) => item.recruitment?.id === invitation.recruitmentId);
  const allowed = as === 'owner' ? post?.author.id === userId : invitation?.invitee.id === userId;
  if (!invitation || !post || !allowed) throw new ApiError(404, 'Không tìm thấy lời mời.');
  if (invitation.status !== 'PENDING') throw conflict('Lời mời này đã được xử lý.');
  return { invitation, post: post as Post & { recruitment: NonNullable<Post['recruitment']> } };
}

export async function cancelInvitation(invitationId: string): Promise<void> {
  await mockDb.delay(200);
  const userId = requireSession();
  const data = membershipStore.load();
  const { invitation } = pendingInvitation(data, mockStore.load().posts, invitationId, userId, 'owner');
  invitation.status = 'CANCELLED';
  invitation.respondedAt = nowIso();
  membershipStore.save(data);
}

export async function listMyInvitations(query: PageQuery & { status?: InvitationStatus } = {}, signal?: AbortSignal) {
  await mockDb.delay(250);
  signal?.throwIfAborted();
  const userId = requireSession();
  const items = membershipStore
    .load()
    .invitations.filter((item) => item.invitee.id === userId && (!query.status || item.status === query.status));
  return pageOf(items, query);
}

export async function acceptInvitation(invitationId: string): Promise<MembershipResult> {
  await mockDb.delay(300);
  const userId = requireSession();
  const store = mockStore.load();
  const data = membershipStore.load();
  const { invitation, post } = pendingInvitation(data, store.posts, invitationId, userId, 'invitee');
  const added = addMember(post, userId, data);
  invitation.status = 'ACCEPTED';
  invitation.respondedAt = nowIso();
  mockStore.save(store);
  membershipStore.save(data);
  return { ...added, recruitment: recruitmentForViewer(post, userId, data)!, invitation };
}

export async function declineInvitation(invitationId: string): Promise<Invitation> {
  await mockDb.delay(250);
  const userId = requireSession();
  const data = membershipStore.load();
  const { invitation } = pendingInvitation(data, mockStore.load().posts, invitationId, userId, 'invitee');
  invitation.status = 'DECLINED';
  invitation.respondedAt = nowIso();
  membershipStore.save(data);
  return invitation;
}
