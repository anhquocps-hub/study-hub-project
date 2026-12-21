import { NextFunction, Request, Response } from 'express';
import { AdminReportService } from '../services/admin-report.service.js';
import { AdminService } from '../services/admin.service.js';
import { getParamId } from '../utils/params.js';
import { listReportsQuery } from '../validations/admin.validation.js';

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
}
