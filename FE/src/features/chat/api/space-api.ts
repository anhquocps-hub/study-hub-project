// F08: thành viên, kênh, rời / đóng Space (BE đã có từ PR #16).
import { z } from 'zod';
import { request } from '../../../services/http-client';
import { spaceChannelSchema, spaceMemberSchema, type SpaceChannel, type SpaceMember } from '../model/space-schemas';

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
