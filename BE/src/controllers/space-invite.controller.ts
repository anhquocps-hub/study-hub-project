import type { NextFunction, Request, Response } from 'express';
import { SpaceInviteLinkService, SpaceInviteService } from '../services/space-invite.service.js';
import { SpaceService } from '../services/space.service.js';
import { getParamId } from '../utils/params.js';
import { spaceOverviewQuery } from '../validations/space.validation.js';
import { requireUser } from './community.controller.js';

type Handler = (req: Request, res: Response) => Promise<void>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

/** Tự tạo Space, trang /spaces, lời mời bạn bè và link mời (mở rộng F08). */
export const SpaceInviteController = {
  create: handle(async (req, res) => {
    res.status(201).json(await SpaceService.create(requireUser(req).userId, req.body));
  }),
  overview: handle(async (req, res) => {
    const { status } = spaceOverviewQuery.parse(req.query);
    res.status(200).json({ items: await SpaceService.listOverview(requireUser(req).userId, status) });
  }),

  candidates: handle(async (req, res) => {
    const items = await SpaceInviteService.candidates(getParamId(req.params.id), requireUser(req).userId);
    res.status(200).json({ items });
  }),
  invite: handle(async (req, res) => {
    res.status(200).json(await SpaceInviteService.invite(getParamId(req.params.id), requireUser(req).userId, req.body.userIds));
  }),
  listMine: handle(async (req, res) => {
    res.status(200).json({ items: await SpaceInviteService.listMine(requireUser(req).userId) });
  }),
  accept: handle(async (req, res) => {
    res.status(200).json(await SpaceInviteService.accept(getParamId(req.params.id), requireUser(req).userId));
  }),
  decline: handle(async (req, res) => {
    await SpaceInviteService.decline(getParamId(req.params.id), requireUser(req).userId);
    res.status(204).end();
  }),

  createLink: handle(async (req, res) => {
    res.status(201).json(await SpaceInviteLinkService.create(getParamId(req.params.id), requireUser(req).userId, req.body));
  }),
  listLinks: handle(async (req, res) => {
    res.status(200).json({ items: await SpaceInviteLinkService.list(getParamId(req.params.id), requireUser(req).userId) });
  }),
  revokeLink: handle(async (req, res) => {
    await SpaceInviteLinkService.revoke(getParamId(req.params.id), requireUser(req).userId);
    res.status(204).end();
  }),
  previewLink: handle(async (req, res) => {
    res.status(200).json(await SpaceInviteLinkService.preview(getParamId(req.params.code), requireUser(req).userId));
  }),
  joinByLink: handle(async (req, res) => {
    res.status(200).json(await SpaceInviteLinkService.join(getParamId(req.params.code), requireUser(req).userId));
  }),
};
