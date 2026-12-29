import { useEffect, useState } from 'react';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { onUserEvent } from '../../chat';
import * as friendsApi from '../api/friends-api';

/**
 * Tăng số phiên bản mỗi khi có sự kiện realtime (hoặc khi chính mình vừa thay đổi),
 * để các danh sách tải lại mà không cần F5.
 */
const localListeners = new Set<() => void>();
export const notifyFriendsChanged = () => localListeners.forEach((listener) => listener());

function useVersion(events: string[]) {
  const [version, setVersion] = useState(0);
  const key = events.join(',');
  useEffect(() => {
    const bump = () => setVersion((value) => value + 1);
    localListeners.add(bump);
    const offs = key.split(',').map((type) => onUserEvent(type, bump));
    return () => {
      localListeners.delete(bump);
      offs.forEach((off) => off());
    };
  }, [key]);
  return version;
}

export function useFriendship(userId: string) {
  const version = useVersion(['FRIENDSHIP_CHANGED']);
  return useAsyncData(`friendship:${userId}:${version}`, (signal) => friendsApi.getFriendship(userId, signal));
}

export function useFriends() {
  const version = useVersion(['FRIENDSHIP_CHANGED']);
  return useAsyncData(`friends:${version}`, (signal) => friendsApi.listFriends(signal));
}

export function useFriendRequests() {
  const version = useVersion(['FRIENDSHIP_CHANGED']);
  return useAsyncData(`friend-requests:${version}`, (signal) => friendsApi.listFriendRequests(signal));
}

/** Danh sách tin nhắn riêng: tải lại khi có tin mới (DIRECT_UPDATED) hoặc quan hệ bạn bè đổi. */
export function useConversations() {
  const version = useVersion(['DIRECT_UPDATED', 'FRIENDSHIP_CHANGED']);
  return useAsyncData(`conversations:${version}`, (signal) => friendsApi.listConversations(signal));
}

/** Tải lại khi người kia vừa đọc (DIRECT_READ) hoặc vừa kết nối lại, để "Đã xem" luôn đúng (AC-F13-04). */
export function useConversation(conversationId: string) {
  const version = useVersion(['FRIENDSHIP_CHANGED', 'DIRECT_READ', 'connect']);
  return useAsyncData(`conversation:${conversationId}:${version}`, (signal) =>
    friendsApi.getConversation(conversationId, signal),
  );
}
