import { isMockApi } from '../../../shared/lib/api-mode';
import * as realApi from './chat-api';
import * as mockApi from './chat-api.mock';
import * as realSpaceApi from './space-api';
import * as mockSpaceApi from './space-api.mock';

// Hai công tắc: 'rooms' cho phòng chat (Space, cộng đồng), 'chat' cho tin nhắn và realtime (F09).
const rooms = isMockApi('rooms') ? mockApi : realApi;
const messages = isMockApi('chat') ? mockApi : realApi;

export const chatApi = {
  getMyRooms: rooms.getMyRooms,
  getRoom: rooms.getRoom,
  getMessages: messages.getMessages,
  sendMessage: messages.sendMessage,
  updateMessage: messages.updateMessage,
  deleteMessage: messages.deleteMessage,
  getPins: messages.getPins,
  setMessagePinned: messages.setMessagePinned,
  subscribe: messages.subscribe,
  getChannelMembers: messages.getChannelMembers,
  getChannelReads: messages.getChannelReads,
  markChannelRead: messages.markChannelRead,
  sendTyping: messages.sendTyping,
  listNotificationSettings: messages.listNotificationSettings,
  updateNotificationSetting: messages.updateNotificationSetting,
};

/** F08: quản lý Space (thành viên, kênh). Theo công tắc 'rooms'. */
export const spaceApi = isMockApi('rooms') ? mockSpaceApi : realSpaceApi;
