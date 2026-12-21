import { NextFunction, Request, Response } from 'express';
import { AdminReportService } from '../services/admin-report.service.js';
import { AdminService } from '../services/admin.service.js';
import { getParamId } from '../utils/params.js';
import { adminCommunitiesQuery, listReportsQuery } from '../validations/admin.validation.js';
import { requireUser } from './community.controller.js';

export class AdminController {
  static async stats(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await AdminService.stats());
    } catch (error) {
      next(error);
    }
  }

  static async listReports(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await AdminReportService.list(listReportsQuery.parse(req.query)));
    } catch (error) {
      next(error);
    }
  }

  static async getReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await AdminReportService.getDetail(getParamId(req.params.id)));
    } catch (error) {
      next(error);
    }
  }

  static async handleReport(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req.params.id);
      res.status(200).json(await AdminReportService.handle(id, requireUser(req).userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  static async listCommunities(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await AdminService.listCommunities(adminCommunitiesQuery.parse(req.query)));
    } catch (error) {
      next(error);
    }
  }

  static async reviewCommunity(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await AdminService.reviewCommunity(getParamId(req.params.id), req.body));
    } catch (error) {
      next(error);
    }
  }
}
