// Public API của feature chat (chat nhóm trong Space và chat cộng đồng môn học).
export { ChatWorkspace } from './components/ChatWorkspace';
export { DirectChat } from './components/DirectChat';
export { SpaceSettings } from './components/SpaceSettings';
export { useChatRoom, useMyRooms } from './hooks/useChat';
export type { ChatRoom, RoomSummary } from './model/chat-schemas';
// Kết nối realtime dùng chung (F09, F11).
export { onUserEvent, setRealtimeUser } from './api/chat-api';
