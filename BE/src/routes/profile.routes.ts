import { Router } from 'express';
import { ProfileController } from '../controllers/profile.controller.js';
import { authenticate, optionalAuthenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { updateProfileSchema } from '../validations/profile.validation.js';

export const profileRouter = Router();

profileRouter.get('/profiles/me', authenticate, ProfileController.getProfile);
profileRouter.patch('/profiles/me', authenticate, validateBody(updateProfileSchema), ProfileController.updateMyProfile);
profileRouter.put('/profiles/me/avatar', authenticate, ProfileController.setImage('avatar'));
profileRouter.delete('/profiles/me/avatar', authenticate, ProfileController.removeImage('avatar'));
profileRouter.put('/profiles/me/cover', authenticate, ProfileController.setImage('cover'));
profileRouter.delete('/profiles/me/cover', authenticate, ProfileController.removeImage('cover'));
profileRouter.get('/profiles/:userId', optionalAuthenticate, ProfileController.getProfile);
