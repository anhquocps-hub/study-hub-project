import { Role } from '@prisma/client';
import { Router } from 'express';
import { AdminController } from '../controllers/admin.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

export const adminRouter = Router();

// Mọi đường dẫn /admin/... đều cần quyền Admin.
adminRouter.use('/admin', authenticate, authorize(Role.ADMIN));

adminRouter.get('/admin/stats', AdminController.stats);

adminRouter.get('/admin/reports', AdminController.listReports);
adminRouter.get('/admin/reports/:id', AdminController.getReport);
