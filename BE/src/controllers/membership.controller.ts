import { NextFunction, Request, Response } from 'express';
import { InvitationService, JoinRequestService } from '../services/membership.service.js';
import { getParamId } from '../utils/params.js';
import {
  createInvitationSchema,
  createJoinRequestSchema,
  listInvitationsQuery,
  listJoinRequestsQuery,
} from '../validations/membership.validation.js';
import { requireUser } from './community.controller.js';

type Handler = (req: Request, res: Response) => Promise<void>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

/** F07: yêu cầu tham gia và lời mời (specs/F07-join-request-space). */
export const MembershipController = {
  createJoinRequest: handle(async (req, res) => {
    // Body tùy chọn: gửi không kèm lời nhắn thì req.body có thể trống.
    const { message } = createJoinRequestSchema.parse(req.body ?? {});
    res.status(201).json(await JoinRequestService.create(getParamId(req.params.postId), requireUser(req), message));
  }),
  cancelMyJoinRequest: handle(async (req, res) => {
    await JoinRequestService.cancelMine(getParamId(req.params.postId), requireUser(req));
    res.status(204).end();
  }),
  listJoinRequestsOfPost: handle(async (req, res) => {
    const query = listJoinRequestsQuery.parse(req.query);
    res.status(200).json(await JoinRequestService.listForPost(getParamId(req.params.postId), requireUser(req), query));
  }),
  listMyJoinRequests: handle(async (req, res) => {
    res.status(200).json(await JoinRequestService.listMine(requireUser(req), listJoinRequestsQuery.parse(req.query)));
  }),
  acceptJoinRequest: handle(async (req, res) => {
    res.status(200).json(await JoinRequestService.accept(getParamId(req.params.requestId), requireUser(req)));
  }),
  rejectJoinRequest: handle(async (req, res) => {
    res.status(200).json(await JoinRequestService.reject(getParamId(req.params.requestId), requireUser(req)));
  }),

  createInvitation: handle(async (req, res) => {
    const dto = createInvitationSchema.parse(req.body ?? {});
    res.status(201).json(await InvitationService.create(getParamId(req.params.postId), requireUser(req), dto));
  }),
  cancelInvitation: handle(async (req, res) => {
    await InvitationService.cancel(getParamId(req.params.invitationId), requireUser(req));
    res.status(204).end();
  }),
  listMyInvitations: handle(async (req, res) => {
    res.status(200).json(await InvitationService.listMine(requireUser(req), listInvitationsQuery.parse(req.query)));
  }),
  acceptInvitation: handle(async (req, res) => {
    res.status(200).json(await InvitationService.accept(getParamId(req.params.invitationId), requireUser(req)));
  }),
  declineInvitation: handle(async (req, res) => {
    res.status(200).json(await InvitationService.decline(getParamId(req.params.invitationId), requireUser(req)));
  }),
};
