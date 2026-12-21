import { NextFunction, Request, Response } from 'express';
import { AdminService } from '../services/admin.service.js';

export class AdminController {
  static async stats(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await AdminService.stats());
    } catch (error) {
      next(error);
    }
  }
}
