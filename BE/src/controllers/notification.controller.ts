import { NextFunction, Request, Response } from 'express';
import { NotificationService } from '../services/notification.service.js';
import { listNotificationsQuery } from '../validations/notification.validation.js';
import { requireUser } from './community.controller.js';

type Handler = (req: Request, res: Response) => Promise<void>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

export const NotificationController = {
  list: handle(async (req, res) => {
    res.status(200).json(await NotificationService.list(requireUser(req).userId, listNotificationsQuery.parse(req.query)));
  }),
  markRead: handle(async (req, res) => {
    res.status(200).json(await NotificationService.markRead(requireUser(req).userId, req.body.ids));
  }),
};
