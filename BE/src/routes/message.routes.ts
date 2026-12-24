import { Router } from 'express';
import { MessageController } from '../controllers/message.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

export const messageRouter = Router();

messageRouter.get('/channels/:channelId/messages', authenticate, MessageController.list);
messageRouter.post('/channels/:channelId/messages', authenticate, MessageController.send);
messageRouter.patch('/messages/:messageId', authenticate, MessageController.update);
messageRouter.delete('/messages/:messageId', authenticate, MessageController.remove);
messageRouter.get('/channels/:channelId/pins', authenticate, MessageController.listPins);
messageRouter.put('/messages/:messageId/pin', authenticate, MessageController.pin);
messageRouter.delete('/messages/:messageId/pin', authenticate, MessageController.unpin);
