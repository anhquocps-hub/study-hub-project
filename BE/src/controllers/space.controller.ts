import { NextFunction, Request, Response } from 'express';
import { ChannelService } from '../services/channel.service.js';
import { OwnershipService } from '../services/ownership.service.js';
import { SpaceService } from '../services/space.service.js';
import { getParamId } from '../utils/params.js';
import { requireUser } from './community.controller.js';

export class SpaceController {
  static async listMine(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await SpaceService.listMine(requireUser(req).userId));
    } catch (error) {
      next(error);
    }
  }

  static async getRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await SpaceService.getRoom(getParamId(req.params.id), requireUser(req).userId));
    } catch (error) {
      next(error);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await SpaceService.update(getParamId(req.params.id), requireUser(req).userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  static async close(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await SpaceService.close(getParamId(req.params.id), requireUser(req).userId));
    } catch (error) {
      next(error);
    }
  }

  static async transferOwnership(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req.params.id);
      res.status(200).json(await OwnershipService.transferSpace(id, req.body.userId, requireUser(req).userId));
    } catch (error) {
      next(error);
    }
  }

  static async leave(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await SpaceService.leave(getParamId(req.params.id), requireUser(req).userId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }

  static async listMembers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await SpaceService.listMembers(getParamId(req.params.id), requireUser(req).userId));
    } catch (error) {
      next(error);
    }
  }

  static async changeRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const [id, targetId] = [getParamId(req.params.id), getParamId(req.params.userId)];
      res.status(200).json(await SpaceService.changeRole(id, targetId, requireUser(req).userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  static async kick(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const [id, targetId] = [getParamId(req.params.id), getParamId(req.params.userId)];
      await SpaceService.kick(id, targetId, requireUser(req).userId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }

  static async ban(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const [id, targetId] = [getParamId(req.params.id), getParamId(req.params.userId)];
      await SpaceService.ban(id, targetId, requireUser(req).userId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }

  static async listChannels(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await SpaceService.listChannels(getParamId(req.params.id), requireUser(req).userId));
    } catch (error) {
      next(error);
    }
  }

  static async createChannel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(201).json(await SpaceService.createChannel(getParamId(req.params.id), requireUser(req).userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  static async updateChannel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await ChannelService.update(getParamId(req.params.id), requireUser(req).userId, req.body));
    } catch (error) {
      next(error);
    }
  }

  static async removeChannel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await ChannelService.remove(getParamId(req.params.id), requireUser(req).userId);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}