// F08: thành viên, kênh, rời / đóng Space (BE đã có từ PR #16).
import { z } from 'zod';
import { request } from '../../../services/http-client';
import { chatRoomSchema, type ChatRoom } from '../model/chat-schemas';
import {
  inviteCandidateSchema,
  inviteLinkPreviewSchema,
  inviteLinkSchema,
  inviteResultSchema,
  roleChangesSchema,
  spaceCardSchema,
  spaceChannelSchema,
  spaceInviteSchema,
  spaceMemberSchema,
  type InviteCandidate,
  type InviteLink,
  type InviteLinkExpiry,
  type InviteLinkPreview,
  type InviteResult,
  type RoleChanges,
  type SpaceCard,
  type SpaceChannel,
  type SpaceInvite,
  type SpaceMember,
} from '../model/space-schemas';

const id = encodeURIComponent;

export async function listMembers(spaceId: string, signal?: AbortSignal): Promise<SpaceMember[]> {
  return z.array(spaceMemberSchema).parse(await request(`/spaces/${id(spaceId)}/members`, { signal }));
}

export async function changeRole(spaceId: string, userId: string, role: 'MODERATOR' | 'MEMBER'): Promise<void> {
  await request(`/spaces/${id(spaceId)}/members/${id(userId)}`, { method: 'PATCH', body: JSON.stringify({ role }) });
}

export async function kickMember(spaceId: string, userId: string): Promise<void> {
  await request(`/spaces/${id(spaceId)}/members/${id(userId)}`, { method: 'DELETE' });
}

export async function banMember(spaceId: string, userId: string): Promise<void> {
  await request(`/spaces/${id(spaceId)}/members/${id(userId)}/ban`, { method: 'POST' });
}

/** F15: chủ trao quyền cho một thành viên, mình thành điều hành viên. Chỉ nhóm tự tạo. */
export async function transferOwnership(spaceId: string, userId: string): Promise<RoleChanges> {
  const data = await request(`/spaces/${id(spaceId)}/transfer-ownership`, { method: 'POST', body: JSON.stringify({ userId }) });
  return roleChangesSchema.parse(data);
}

export async function leaveSpace(spaceId: string): Promise<void> {
  await request(`/spaces/${id(spaceId)}/membership`, { method: 'DELETE' });
}

export async function closeSpace(spaceId: string): Promise<void> {
  await request(`/spaces/${id(spaceId)}/close`, { method: 'POST' });
}

export async function listChannels(spaceId: string, signal?: AbortSignal): Promise<SpaceChannel[]> {
  return z.array(spaceChannelSchema).parse(await request(`/spaces/${id(spaceId)}/channels`, { signal }));
}

export async function createChannel(spaceId: string, name: string): Promise<SpaceChannel> {
  const data = await request(`/spaces/${id(spaceId)}/channels`, { method: 'POST', body: JSON.stringify({ name }) });
  return spaceChannelSchema.parse(data);
}

/** Cộng đồng: chủ / điều hành viên thêm kênh. */
export async function createCommunityChannel(communityId: string, name: string): Promise<SpaceChannel> {
  const data = await request(`/communities/${id(communityId)}/channels`, { method: 'POST', body: JSON.stringify({ name }) });
  return spaceChannelSchema.parse(data);
}

export async function renameChannel(channelId: string, name: string): Promise<SpaceChannel> {
  const data = await request(`/channels/${id(channelId)}`, { method: 'PATCH', body: JSON.stringify({ name }) });
  return spaceChannelSchema.parse(data);
}

export async function deleteChannel(channelId: string): Promise<void> {
  await request(`/channels/${id(channelId)}`, { method: 'DELETE' });
}

// ---- Tự tạo Space, trang /spaces, lời mời và link mời ----

const items = <T extends z.ZodType>(schema: T) => z.object({ items: z.array(schema) });

export async function createSpace(input: { name: string; description: string }): Promise<ChatRoom> {
  return chatRoomSchema.parse(await request('/spaces', { method: 'POST', body: JSON.stringify(input) }));
}

export async function listSpaceOverview(status: 'active' | 'closed', signal?: AbortSignal): Promise<SpaceCard[]> {
  return items(spaceCardSchema).parse(await request(`/me/spaces/overview?status=${status}`, { signal })).items;
}

export async function listInviteCandidates(spaceId: string, signal?: AbortSignal): Promise<InviteCandidate[]> {
  return items(inviteCandidateSchema).parse(await request(`/spaces/${id(spaceId)}/invite-candidates`, { signal })).items;
}

export async function inviteToSpace(spaceId: string, userIds: string[]): Promise<InviteResult> {
  const data = await request(`/spaces/${id(spaceId)}/invites`, { method: 'POST', body: JSON.stringify({ userIds }) });
  return inviteResultSchema.parse(data);
}

export async function listMySpaceInvites(signal?: AbortSignal): Promise<SpaceInvite[]> {
  return items(spaceInviteSchema).parse(await request('/me/space-invites', { signal })).items;
}

export async function acceptSpaceInvite(inviteId: string): Promise<{ spaceId: string }> {
  const data = await request(`/space-invites/${id(inviteId)}/accept`, { method: 'POST' });
  return z.object({ spaceId: z.string() }).parse(data);
}

export async function declineSpaceInvite(inviteId: string): Promise<void> {
  await request(`/space-invites/${id(inviteId)}/decline`, { method: 'POST' });
}

export async function listInviteLinks(spaceId: string, signal?: AbortSignal): Promise<InviteLink[]> {
  return items(inviteLinkSchema).parse(await request(`/spaces/${id(spaceId)}/invite-links`, { signal })).items;
}

export async function createInviteLink(spaceId: string, input: { expiresIn: InviteLinkExpiry; maxUses: number | null }): Promise<InviteLink> {
  const data = await request(`/spaces/${id(spaceId)}/invite-links`, { method: 'POST', body: JSON.stringify(input) });
  return inviteLinkSchema.parse(data);
}

export async function revokeInviteLink(linkId: string): Promise<void> {
  await request(`/invite-links/${id(linkId)}`, { method: 'DELETE' });
}

export async function previewInviteLink(code: string, signal?: AbortSignal): Promise<InviteLinkPreview> {
  return inviteLinkPreviewSchema.parse(await request(`/invites/${id(code)}`, { signal }));
}

export async function joinByInviteLink(code: string): Promise<{ spaceId: string }> {
  const data = await request(`/invites/${id(code)}/join`, { method: 'POST' });
  return z.object({ spaceId: z.string() }).parse(data);
}
