import { NextFunction, Request, Response } from 'express';
import { CommunityService } from '../services/community.service.js';
import { OwnershipService } from '../services/ownership.service.js';
import { UnauthorizedError } from '../utils/errors.js';
import { getParamId } from '../utils/params.js';
import { listCommunitiesQuery, listMembersQuery } from '../validations/community.validation.js';

export function requireUser(req: Request) {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}

export class CommunityController {
  static async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listCommunitiesQuery.parse(req.query);
      res.status(200).json(await CommunityService.list(requireUser(req).userId, query));
    } catch (error) {
      next(error);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(201).json(await CommunityService.create(requireUser(req), req.body));
    } catch (error) {
      next(error);
    }
  }

  static async createChannel(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(201).json(await CommunityService.createChannel(getParamId(req.params.id), requireUser(req), req.body.name));
    } catch (error) {
      next(error);
    }
  }

  static async getDetail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await CommunityService.getView(getParamId(req.params.id), req.user ?? null));
    } catch (error) {
      next(error);
    }
  }

    static async getChatRoom(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await CommunityService.getChatRoom(getParamId(req.params.id), requireUser(req)));
    } catch (error) {
      next(error);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await CommunityService.update(getParamId(req.params.id), requireUser(req), req.body));
    } catch (error) {
      next(error);
    }
  }

  static async archive(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await CommunityService.archive(getParamId(req.params.id), requireUser(req));
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }

  static async join(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await CommunityService.join(getParamId(req.params.id), requireUser(req)));
    } catch (error) {
      next(error);
    }
  }

  static async cancelJoinRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await CommunityService.cancelJoinRequest(getParamId(req.params.id), requireUser(req)));
    } catch (error) {
      next(error);
    }
  }

  static async transferOwnership(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = getParamId(req.params.id);
      res.status(200).json(await OwnershipService.transferCommunity(id, req.body.userId, requireUser(req)));
    } catch (error) {
      next(error);
    }
  }

  static async leave(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      res.status(200).json(await CommunityService.leave(getParamId(req.params.id), requireUser(req)));
    } catch (error) {
      next(error);
    }
  }

  static async listMembers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const query = listMembersQuery.parse(req.query);
      res.status(200).json(await CommunityService.listMembers(getParamId(req.params.id), requireUser(req), query));
    } catch (error) {
      next(error);
    }
  }

  static async updateMember(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const [id, targetId] = [getParamId(req.params.id), getParamId(req.params.userId)];
      res.status(200).json(await CommunityService.updateMember(id, targetId, requireUser(req), req.body));
    } catch (error) {
      next(error);
    }
  }

  static async banMember(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await CommunityService.banMember(getParamId(req.params.id), getParamId(req.params.userId), requireUser(req));
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }

  static async unbanMember(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await CommunityService.unbanMember(getParamId(req.params.id), getParamId(req.params.userId), requireUser(req));
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }

  static async kickMember(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      await CommunityService.kickMember(getParamId(req.params.id), getParamId(req.params.userId), requireUser(req));
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  }
}