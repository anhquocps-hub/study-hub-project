// Public API của feature chat (chat nhóm trong Space và chat cộng đồng môn học).
export { ChatWorkspace } from './components/ChatWorkspace';
export { DirectChat } from './components/DirectChat';
export { SpaceSettings } from './components/SpaceSettings';
export { CreateSpaceDialog } from './components/CreateSpaceDialog';
export { InviteMembersDialog } from './components/InviteMembersDialog';
export { SpaceInvitesList } from './components/SpaceInvitesList';
export { spaceApi } from './api';
export type { InviteLinkPreview, SpaceCard } from './model/space-schemas';
export { useChatRoom, useMyRooms } from './hooks/useChat';
export { useGroupRoleChanged } from './hooks/useGroupRoleChanged';
export { isMuted, useGroupUnread, useNotificationSettings } from './hooks/useGroupRealtime';
export type { ChatRoom, RoomSummary } from './model/chat-schemas';
// Kết nối realtime dùng chung (F09, F11).
export { onUserEvent, setRealtimeUser } from './api/chat-api';
