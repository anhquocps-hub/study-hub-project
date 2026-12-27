import { Router } from 'express';
import { MessageController } from '../controllers/message.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { markChannelReadSchema } from '../validations/read.validation.js';

export const messageRouter = Router();

messageRouter.get('/channels/:channelId/messages', authenticate, MessageController.list);
messageRouter.post('/channels/:channelId/messages', authenticate, MessageController.send);
messageRouter.patch('/messages/:messageId', authenticate, MessageController.update);
messageRouter.delete('/messages/:messageId', authenticate, MessageController.remove);
messageRouter.get('/channels/:channelId/pins', authenticate, MessageController.listPins);
messageRouter.get('/channels/:channelId/members', authenticate, MessageController.listMembers);
messageRouter.post('/channels/:channelId/read', authenticate, validateBody(markChannelReadSchema), MessageController.markRead);
messageRouter.get('/channels/:channelId/reads', authenticate, MessageController.listReads);
messageRouter.get('/me/notification-settings', authenticate, MessageController.listNotificationSettings);
messageRouter.put('/me/notification-settings/:kind/:groupId', authenticate, MessageController.updateNotificationSetting);
messageRouter.put('/messages/:messageId/pin', authenticate, MessageController.pin);
messageRouter.delete('/messages/:messageId/pin', authenticate, MessageController.unpin);
