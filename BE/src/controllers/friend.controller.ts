import { NextFunction, Request, Response } from 'express';
import { DirectService } from '../services/direct.service.js';
import { FriendService } from '../services/friend.service.js';
import { getParamId } from '../utils/params.js';
import { requireUser } from './community.controller.js';

type Handler = (req: Request) => Promise<unknown>;

/** Bọc handler: trả JSON với status cho sẵn, lỗi chuyển cho error middleware. */
function handle(fn: Handler, status = 200) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await fn(req);
      if (data === undefined) res.status(204).end();
      else res.status(status).json(data);
    } catch (error) {
      next(error);
    }
  };
}

const me = (req: Request) => requireUser(req).userId;
const param = (req: Request, name: string) => getParamId(req.params[name]);

export const FriendController = {
  status: handle((req) => FriendService.status(me(req), param(req, 'userId'))),
  request: handle((req) => FriendService.request(me(req), param(req, 'userId')), 201),
  accept: handle((req) => FriendService.accept(param(req, 'requestId'), me(req))),
  removeRequest: handle((req) => FriendService.removeRequest(param(req, 'requestId'), me(req))),
  unfriend: handle((req) => FriendService.unfriend(me(req), param(req, 'userId'))),
  listFriends: handle((req) => FriendService.listFriends(me(req))),
  listRequests: handle((req) => FriendService.listRequests(me(req))),
};

export const DirectController = {
  list: handle((req) => DirectService.list(me(req))),
  get: handle((req) => DirectService.get(param(req, 'id'), me(req))),
  open: handle((req) => DirectService.open(me(req), param(req, 'userId'))),
  markRead: handle((req) => DirectService.markRead(param(req, 'id'), me(req))),
};
