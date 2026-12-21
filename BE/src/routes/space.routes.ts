import { Router } from 'express';
import { SpaceController } from '../controllers/space.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import {
  changeRoleSchema,
  createChannelSchema,
  updateChannelSchema,
  updateSpaceSchema,
} from '../validations/space.validation.js';

export const spaceRouter = Router();

spaceRouter.get('/me/spaces', authenticate, SpaceController.listMine);

spaceRouter.get('/spaces/:id', authenticate, SpaceController.getRoom);
spaceRouter.patch('/spaces/:id', authenticate, validateBody(updateSpaceSchema), SpaceController.update);
spaceRouter.post('/spaces/:id/close', authenticate, SpaceController.close);
spaceRouter.delete('/spaces/:id/membership', authenticate, SpaceController.leave);

spaceRouter.get('/spaces/:id/members', authenticate, SpaceController.listMembers);
spaceRouter.patch(
  '/spaces/:id/members/:userId',
  authenticate,
  validateBody(changeRoleSchema),
  SpaceController.changeRole,
);
spaceRouter.delete('/spaces/:id/members/:userId', authenticate, SpaceController.kick);
spaceRouter.post('/spaces/:id/members/:userId/ban', authenticate, SpaceController.ban);

spaceRouter.get('/spaces/:id/channels', authenticate, SpaceController.listChannels);
spaceRouter.post(
  '/spaces/:id/channels',
  authenticate,
  validateBody(createChannelSchema),
  SpaceController.createChannel,
);
spaceRouter.patch('/channels/:id', authenticate, validateBody(updateChannelSchema), SpaceController.updateChannel);
spaceRouter.delete('/channels/:id', authenticate, SpaceController.removeChannel);