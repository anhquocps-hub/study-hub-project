import { Request, Response, NextFunction } from 'express';
import { AcademicService } from '../services/academic.service.js';
import { UnauthorizedError } from '../utils/errors.js';
import { listSubjectsQuery } from '../validations/academic.validation.js';

function requireUserId(req: Request): string {
  if (!req.user) throw new UnauthorizedError();
  return req.user.userId;
}

export class AcademicController {
  static async getUniversities(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const universities = await AcademicService.getUniversities();
      res.status(200).json(universities);
    } catch (error) {
      next(error);
    }
  }

  static async getMajors(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const universityId = req.query.universityId ? String(req.query.universityId) : undefined;
      const majors = await AcademicService.getMajors(universityId, req.query.includeArchived === 'true');
      res.status(200).json(majors);
    } catch (error) {
      next(error);
    }
  }

  static async getSubjects(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { universityId, majorId } = listSubjectsQuery.parse(req.query);
      res.status(200).json(await AcademicService.getSubjects(universityId, majorId));
    } catch (error) {
      next(error);
    }
  }

  static async getMyAcademic(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await AcademicService.getMyAcademic(requireUserId(req)));
    } catch (error) {
      next(error);
    }
  }

  static async saveMyAcademic(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await AcademicService.saveMyAcademic(requireUserId(req), req.body));
    } catch (error) {
      next(error);
    }
  }
}
