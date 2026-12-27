import { Router } from 'express';
import { CommunityController } from '../controllers/community.controller.js';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { createChannelSchema } from '../validations/space.validation.js';
import {
  createCommunitySchema,
  transferOwnershipSchema,
  updateCommunitySchema,
  updateMemberSchema,
} from '../validations/community.validation.js';

export const communityRouter = Router();

communityRouter.get('/communities', authenticate, CommunityController.list);
communityRouter.post('/communities', authenticate, validateBody(createCommunitySchema), CommunityController.create);
communityRouter.get('/communities/:id', optionalAuthenticate, CommunityController.getDetail);
communityRouter.get('/communities/:id/chat', authenticate, CommunityController.getChatRoom);
communityRouter.post(
  '/communities/:id/channels',
  authenticate,
  validateBody(createChannelSchema),
  CommunityController.createChannel,
);
communityRouter.patch('/communities/:id', authenticate, validateBody(updateCommunitySchema), CommunityController.update);
communityRouter.delete('/communities/:id', authenticate, CommunityController.archive);

communityRouter.post(
  '/communities/:id/transfer-ownership',
  authenticate,
  validateBody(transferOwnershipSchema),
  CommunityController.transferOwnership,
);

communityRouter.post('/communities/:id/join', authenticate, CommunityController.join);
communityRouter.delete('/communities/:id/join-request', authenticate, CommunityController.cancelJoinRequest);
communityRouter.delete('/communities/:id/membership', authenticate, CommunityController.leave);

communityRouter.get('/communities/:id/members', authenticate, CommunityController.listMembers);
communityRouter.patch(
  '/communities/:id/members/:userId',
  authenticate,
  validateBody(updateMemberSchema),
  CommunityController.updateMember,
);
communityRouter.delete('/communities/:id/members/:userId', authenticate, CommunityController.kickMember);
communityRouter.post('/communities/:id/members/:userId/ban', authenticate, CommunityController.banMember);
communityRouter.delete('/communities/:id/members/:userId/ban', authenticate, CommunityController.unbanMember);