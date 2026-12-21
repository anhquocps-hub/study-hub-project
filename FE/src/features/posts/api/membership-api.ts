// F07 — yêu cầu tham gia và lời mời (openapi tag F07).
import { request } from '../../../services/http-client';
import { appendPageQuery, type Page, type PageQuery } from '../../../shared/lib/pagination';
import {
  invitationPageSchema,
  invitationSchema,
  joinRequestPageSchema,
  joinRequestSchema,
  membershipResultSchema,
  type Invitation,
  type JoinRequest,
  type MembershipResult,
} from '../model/membership-schemas';
import type { InvitationStatus, JoinRequestStatus } from '../model/recruitment-schemas';

const post = (postId: string) => `/posts/${encodeURIComponent(postId)}`;

function listPath(path: string, query: PageQuery & { status?: string }) {
  const params = new URLSearchParams();
  if (query.status) params.set('status', query.status);
  appendPageQuery(params, query);
  return params.size ? `${path}?${params}` : path;
}

export async function createJoinRequest(postId: string, message: string): Promise<JoinRequest> {
  const data = await request(`${post(postId)}/join-requests`, { method: 'POST', body: JSON.stringify({ message }) });
  return joinRequestSchema.parse(data);
}

export async function cancelMyJoinRequest(postId: string): Promise<void> {
  await request(`${post(postId)}/join-requests/me`, { method: 'DELETE' });
}

export async function listJoinRequests(
  postId: string,
  query: PageQuery & { status?: JoinRequestStatus } = {},
  signal?: AbortSignal,
): Promise<Page<JoinRequest>> {
  return joinRequestPageSchema.parse(await request(listPath(`${post(postId)}/join-requests`, query), { signal }));
}

export async function listMyJoinRequests(query: PageQuery & { status?: JoinRequestStatus } = {}, signal?: AbortSignal) {
  return joinRequestPageSchema.parse(await request(listPath('/me/join-requests', query), { signal }));
}

export async function acceptJoinRequest(requestId: string): Promise<MembershipResult> {
  const data = await request(`/join-requests/${encodeURIComponent(requestId)}/accept`, { method: 'POST' });
  return membershipResultSchema.parse(data);
}

export async function rejectJoinRequest(requestId: string): Promise<JoinRequest> {
  const data = await request(`/join-requests/${encodeURIComponent(requestId)}/reject`, { method: 'POST' });
  return joinRequestSchema.parse(data);
}

export async function createInvitation(postId: string, inviteeId: string, message: string): Promise<Invitation> {
  const data = await request(`${post(postId)}/invitations`, { method: 'POST', body: JSON.stringify({ inviteeId, message }) });
  return invitationSchema.parse(data);
}

export async function cancelInvitation(invitationId: string): Promise<void> {
  await request(`/invitations/${encodeURIComponent(invitationId)}`, { method: 'DELETE' });
}

export async function listMyInvitations(query: PageQuery & { status?: InvitationStatus } = {}, signal?: AbortSignal) {
  return invitationPageSchema.parse(await request(listPath('/me/invitations', query), { signal }));
}

export async function acceptInvitation(invitationId: string): Promise<MembershipResult> {
  const data = await request(`/invitations/${encodeURIComponent(invitationId)}/accept`, { method: 'POST' });
  return membershipResultSchema.parse(data);
}

export async function declineInvitation(invitationId: string): Promise<Invitation> {
  const data = await request(`/invitations/${encodeURIComponent(invitationId)}/decline`, { method: 'POST' });
  return invitationSchema.parse(data);
}
