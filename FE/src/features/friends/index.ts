// Public API của feature friends: kết bạn và nhắn tin riêng 1-1 (chỉ giữa bạn bè).
export * as friendsApi from './api/friends-api';
export { FriendActions } from './components/FriendActions';
export { FriendRequestsList } from './components/FriendRequestsList';
export {
  notifyFriendsChanged,
  useConversation,
  useConversations,
  useFriendRequests,
  useFriends,
} from './hooks/useFriends';
export type { Conversation, Friend, UserSummary } from './model/friend-schemas';
