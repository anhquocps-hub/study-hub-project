import { NextFunction, Request, Response } from 'express';
import { ReportService } from '../services/report.service.js';
import { listMyReportsQuery } from '../validations/report.validation.js';
import { requireUser } from './community.controller.js';

export class ReportController {
  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(201).json(await ReportService.create(requireUser(req).userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  static async listMine(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listMyReportsQuery.parse(req.query);
      res.status(200).json(await ReportService.listMine(requireUser(req).userId, query));
    } catch (error) {
      next(error);
    }
  }
}
