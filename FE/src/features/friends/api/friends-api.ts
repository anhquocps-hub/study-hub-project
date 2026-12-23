// Kết bạn + nhắn tin riêng (chỉ giữa bạn bè). Chỉ có API thật: tính năng mới, chưa cần bản mock.
import { z } from 'zod';
import { request } from '../../../services/http-client';
import {
  conversationSchema,
  friendRequestsSchema,
  friendSchema,
  friendshipSchema,
  type Conversation,
  type Friend,
  type FriendRequests,
  type Friendship,
} from '../model/friend-schemas';

const id = encodeURIComponent;

export async function getFriendship(userId: string, signal?: AbortSignal): Promise<Friendship> {
  return friendshipSchema.parse(await request(`/users/${id(userId)}/friendship`, { signal }));
}

/** Gửi lời mời; nếu người kia đã mời mình trước thì thành bạn bè luôn. */
export async function sendFriendRequest(userId: string): Promise<Friendship> {
  return friendshipSchema.parse(await request(`/users/${id(userId)}/friend-request`, { method: 'POST' }));
}

export async function acceptFriendRequest(requestId: string): Promise<Friendship> {
  return friendshipSchema.parse(await request(`/friend-requests/${id(requestId)}/accept`, { method: 'POST' }));
}

/** Người nhận từ chối, hoặc người gửi hủy lời mời. */
export async function removeFriendRequest(requestId: string): Promise<void> {
  await request(`/friend-requests/${id(requestId)}`, { method: 'DELETE' });
}

export async function unfriend(userId: string): Promise<void> {
  await request(`/users/${id(userId)}/friendship`, { method: 'DELETE' });
}

export async function listFriends(signal?: AbortSignal): Promise<Friend[]> {
  return z.array(friendSchema).parse(await request('/me/friends', { signal }));
}

export async function listFriendRequests(signal?: AbortSignal): Promise<FriendRequests> {
  return friendRequestsSchema.parse(await request('/me/friend-requests', { signal }));
}

export async function listConversations(signal?: AbortSignal): Promise<Conversation[]> {
  return z.array(conversationSchema).parse(await request('/me/conversations', { signal }));
}

export async function getConversation(conversationId: string, signal?: AbortSignal): Promise<Conversation> {
  return conversationSchema.parse(await request(`/me/conversations/${id(conversationId)}`, { signal }));
}

/** Mở (hoặc tạo lần đầu) cuộc trò chuyện với một người bạn. */
export async function openConversation(userId: string): Promise<Conversation> {
  return conversationSchema.parse(await request(`/users/${id(userId)}/conversation`, { method: 'POST' }));
}

export async function markConversationRead(conversationId: string): Promise<void> {
  await request(`/me/conversations/${id(conversationId)}/read`, { method: 'POST' });
}
