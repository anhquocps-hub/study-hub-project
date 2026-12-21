import { isMockApi } from '../../../shared/lib/api-mode';
import * as realApi from './chat-api';
import * as mockApi from './chat-api.mock';

// Phòng chat (Space, cộng đồng) đã có BE; tin nhắn thì chưa (F09). Tách hai công tắc để trang cộng đồng
// chạy với BE thật trong khi tin nhắn vẫn mock: 'rooms' cho getMyRooms, getRoom; 'chat' cho phần tin nhắn.
const rooms = isMockApi('rooms') ? mockApi : realApi;
const messages = isMockApi('chat') ? mockApi : realApi;

export const chatApi = {
  getMyRooms: rooms.getMyRooms,
  getRoom: rooms.getRoom,
  getMessages: messages.getMessages,
  sendMessage: messages.sendMessage,
  subscribe: messages.subscribe,
};
