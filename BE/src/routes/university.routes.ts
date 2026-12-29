import { Router } from 'express';
import { Role } from '@prisma/client';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { UniversityService } from '../services/university.service.js';
import { getParamId } from '../utils/params.js';
import { createUniversitySchema, majorNameSchema, universityDomainsSchema } from '../validations/university.validation.js';

/** F14b — Admin quản lý trường và ngành. Express 5 tự chuyển lỗi của handler async sang error middleware. */
export const universityRouter = Router();
const admin = [authenticate, authorize(Role.ADMIN)];

universityRouter.get('/admin/universities', ...admin, async (_req, res) => {
  res.json(await UniversityService.list());
});
universityRouter.post('/admin/universities', ...admin, validateBody(createUniversitySchema), async (req, res) => {
  res.status(201).json(await UniversityService.create(req.user!.userId, req.body));
});
universityRouter.patch('/admin/universities/:id', ...admin, validateBody(universityDomainsSchema), async (req, res) => {
  res.json(await UniversityService.setDomains(getParamId(req.params.id), req.body.emailDomains));
});
universityRouter.get('/admin/universities/:id/majors', ...admin, async (req, res) => {
  res.json(await UniversityService.listMajors(getParamId(req.params.id)));
});
universityRouter.post('/admin/universities/:id/majors', ...admin, validateBody(majorNameSchema), async (req, res) => {
  res.status(201).json(await UniversityService.addMajor(getParamId(req.params.id), req.body.name));
});
universityRouter.patch('/admin/majors/:id', ...admin, validateBody(majorNameSchema), async (req, res) => {
  res.json(await UniversityService.renameMajor(getParamId(req.params.id), req.body.name));
});
universityRouter.delete('/admin/majors/:id', ...admin, async (req, res) => {
  await UniversityService.removeMajor(getParamId(req.params.id));
  res.status(204).send();
});
