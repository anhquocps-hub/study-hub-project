import { Router } from 'express';
import { Role } from '@prisma/client';
import { AdminController, ReportController } from '../controllers/admin.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { createReportSchema, reportNoteSchema, resolveReportSchema } from '../validations/report.validation.js';

export const reportRouter = Router();
reportRouter.post('/reports', authenticate, validateBody(createReportSchema), ReportController.create);

/** BR-F12-13: mọi đường dẫn /admin/* chỉ cho ADMIN. */
export const adminRouter = Router();
adminRouter.use('/admin', authenticate, authorize(Role.ADMIN));

adminRouter.get('/admin/stats', AdminController.stats);

adminRouter.get('/admin/reports', AdminController.listReports);
adminRouter.post('/admin/reports/:reportId/review', AdminController.reviewReport);
adminRouter.post('/admin/reports/:reportId/resolve', validateBody(resolveReportSchema), AdminController.resolveReport);
adminRouter.post('/admin/reports/:reportId/reject', validateBody(reportNoteSchema), AdminController.rejectReport);

adminRouter.get('/admin/posts', AdminController.listPosts);
adminRouter.post('/admin/posts/:postId/remove', AdminController.removePost);
adminRouter.post('/admin/posts/:postId/restore', AdminController.restorePost);

adminRouter.get('/admin/communities', AdminController.listCommunities);
adminRouter.post('/admin/communities/:communityId/:action', AdminController.changeCommunityStatus);

adminRouter.get('/admin/users/:userId/activity', AdminController.userActivity);
// BR-F12-20: gỡ ảnh hồ sơ vi phạm.
adminRouter.delete('/admin/users/:userId/avatar', AdminController.removeProfileImage('avatar'));
adminRouter.delete('/admin/users/:userId/cover', AdminController.removeProfileImage('cover'));
