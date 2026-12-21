import { Router } from 'express';
import { AcademicController } from '../controllers/academic.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { saveAcademicSchema } from '../validations/academic.validation.js';

export const academicRouter = Router();

academicRouter.get('/universities', AcademicController.getUniversities);
academicRouter.get('/majors', AcademicController.getMajors);
academicRouter.get('/subjects', AcademicController.getSubjects);
academicRouter.get('/profiles/me/academic', authenticate, AcademicController.getMyAcademic);
academicRouter.put(
  '/profiles/me/academic',
  authenticate,
  validateBody(saveAcademicSchema),
  AcademicController.saveMyAcademic,
);
