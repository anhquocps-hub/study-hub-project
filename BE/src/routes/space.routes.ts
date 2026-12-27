import { Router } from 'express';
import { SpaceInviteController } from '../controllers/space-invite.controller.js';
import { SpaceController } from '../controllers/space.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { transferOwnershipSchema } from '../validations/community.validation.js';
import {
  changeRoleSchema,
  createChannelSchema,
  createInviteLinkSchema,
  createSpaceSchema,
  inviteToSpaceSchema,
  updateChannelSchema,
  updateSpaceSchema,
} from '../validations/space.validation.js';

export const spaceRouter = Router();

spaceRouter.get('/me/spaces', authenticate, SpaceController.listMine);
spaceRouter.get('/me/spaces/overview', authenticate, SpaceInviteController.overview);
spaceRouter.post('/spaces', authenticate, validateBody(createSpaceSchema), SpaceInviteController.create);

// Lời mời bạn bè
spaceRouter.get('/spaces/:id/invite-candidates', authenticate, SpaceInviteController.candidates);
spaceRouter.post('/spaces/:id/invites', authenticate, validateBody(inviteToSpaceSchema), SpaceInviteController.invite);
spaceRouter.get('/me/space-invites', authenticate, SpaceInviteController.listMine);
spaceRouter.post('/space-invites/:id/accept', authenticate, SpaceInviteController.accept);
spaceRouter.post('/space-invites/:id/decline', authenticate, SpaceInviteController.decline);

// Link mời
spaceRouter.get('/spaces/:id/invite-links', authenticate, SpaceInviteController.listLinks);
spaceRouter.post('/spaces/:id/invite-links', authenticate, validateBody(createInviteLinkSchema), SpaceInviteController.createLink);
spaceRouter.delete('/invite-links/:id', authenticate, SpaceInviteController.revokeLink);
spaceRouter.get('/invites/:code', authenticate, SpaceInviteController.previewLink);
spaceRouter.post('/invites/:code/join', authenticate, SpaceInviteController.joinByLink);

spaceRouter.get('/spaces/:id', authenticate, SpaceController.getRoom);
spaceRouter.patch('/spaces/:id', authenticate, validateBody(updateSpaceSchema), SpaceController.update);
spaceRouter.post('/spaces/:id/close', authenticate, SpaceController.close);
spaceRouter.post(
  '/spaces/:id/transfer-ownership',
  authenticate,
  validateBody(transferOwnershipSchema),
  SpaceController.transferOwnership,
);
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