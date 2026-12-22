import { Router } from 'express';
import { NotificationController } from '../controllers/notification.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { markReadSchema } from '../validations/notification.validation.js';

export const notificationRouter = Router();

notificationRouter.get('/me/notifications', authenticate, NotificationController.list);
notificationRouter.post('/me/notifications/read', authenticate, validateBody(markReadSchema), NotificationController.markRead);
