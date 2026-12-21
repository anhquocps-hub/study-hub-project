import { Role } from '@prisma/client';
import { Router } from 'express';
import { AdminController } from '../controllers/admin.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { handleReportSchema, reviewCommunitySchema } from '../validations/admin.validation.js';

export const adminRouter = Router();

// Mọi đường dẫn /admin/... đều cần quyền Admin.
adminRouter.use('/admin', authenticate, authorize(Role.ADMIN));

adminRouter.get('/admin/stats', AdminController.stats);

adminRouter.get('/admin/reports', AdminController.listReports);
adminRouter.get('/admin/reports/:id', AdminController.getReport);
adminRouter.patch('/admin/reports/:id', validateBody(handleReportSchema), AdminController.handleReport);

adminRouter.get('/admin/communities', AdminController.listCommunities);
adminRouter.patch(
  '/admin/communities/:id/review',
  validateBody(reviewCommunitySchema),
  AdminController.reviewCommunity,
);

adminRouter.get('/admin/spaces', AdminController.listSpaces);
adminRouter.post('/admin/spaces/:id/close', AdminController.closeSpace);
