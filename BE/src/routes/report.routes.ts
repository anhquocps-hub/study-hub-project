import { Router } from 'express';
import { ReportController } from '../controllers/report.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { createReportSchema } from '../validations/report.validation.js';

export const reportRouter = Router();

reportRouter.post('/reports', authenticate, validateBody(createReportSchema), ReportController.create);
reportRouter.get('/me/reports', authenticate, ReportController.listMine);
