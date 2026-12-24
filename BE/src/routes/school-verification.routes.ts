import { Router, type Request } from 'express';
import { Role } from '@prisma/client';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { SchoolVerificationService } from '../services/school-verification.service.js';
import { UnauthorizedError } from '../utils/errors.js';
import { getParamId } from '../utils/params.js';
import {
  confirmSchoolCodeSchema,
  sendSchoolCodeSchema,
  universityDomainsSchema,
} from '../validations/school-verification.validation.js';

/** F14 — xác minh trường. Express 5 tự chuyển lỗi của handler async sang error middleware. */
export const schoolVerificationRouter = Router();

function userId(req: Request): string {
  if (!req.user) throw new UnauthorizedError();
  return req.user.userId;
}

schoolVerificationRouter.get('/me/school-verification', authenticate, async (req, res) => {
  res.json(await SchoolVerificationService.status(userId(req)));
});
schoolVerificationRouter.post(
  '/me/school-verification/email',
  authenticate,
  validateBody(sendSchoolCodeSchema),
  async (req, res) => {
    res.json(await SchoolVerificationService.sendCode(userId(req), req.body.email));
  },
);
schoolVerificationRouter.post(
  '/me/school-verification/confirm',
  authenticate,
  validateBody(confirmSchoolCodeSchema),
  async (req, res) => {
    res.json(await SchoolVerificationService.confirm(userId(req), req.body.code));
  },
);
schoolVerificationRouter.delete('/me/school-verification', authenticate, async (req, res) => {
  await SchoolVerificationService.remove(userId(req));
  res.status(204).send();
});

const admin = [authenticate, authorize(Role.ADMIN)];
schoolVerificationRouter.get('/admin/universities', ...admin, async (_req, res) => {
  res.json(await SchoolVerificationService.listUniversities());
});
schoolVerificationRouter.patch(
  '/admin/universities/:id',
  ...admin,
  validateBody(universityDomainsSchema),
  async (req, res) => {
    res.json(await SchoolVerificationService.setDomains(getParamId(req.params.id), req.body.emailDomains));
  },
);
schoolVerificationRouter.delete('/admin/users/:id/school-verification', ...admin, async (req, res) => {
  await SchoolVerificationService.adminRevoke(getParamId(req.params.id));
  res.status(204).send();
});
