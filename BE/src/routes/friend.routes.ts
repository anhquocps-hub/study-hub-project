import { Router } from 'express';
import { DirectController, FriendController } from '../controllers/friend.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

/** Kết bạn và nhắn tin riêng 1-1 (chỉ giữa bạn bè). Tin nhắn đi qua /channels/:channelId/messages. */
export const friendRouter = Router();

friendRouter.get('/me/friends', authenticate, FriendController.listFriends);
friendRouter.get('/me/friend-requests', authenticate, FriendController.listRequests);
friendRouter.get('/users/:userId/friendship', authenticate, FriendController.status);
friendRouter.post('/users/:userId/friend-request', authenticate, FriendController.request);
friendRouter.delete('/users/:userId/friendship', authenticate, FriendController.unfriend);
friendRouter.post('/friend-requests/:requestId/accept', authenticate, FriendController.accept);
friendRouter.delete('/friend-requests/:requestId', authenticate, FriendController.removeRequest);

friendRouter.get('/me/conversations', authenticate, DirectController.list);
friendRouter.get('/me/conversations/:id', authenticate, DirectController.get);
friendRouter.post('/me/conversations/:id/read', authenticate, DirectController.markRead);
friendRouter.post('/users/:userId/conversation', authenticate, DirectController.open);
