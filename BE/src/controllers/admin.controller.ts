import { NextFunction, Request, Response } from 'express';
import { AdminService } from '../services/admin.service.js';
import { ReportService } from '../services/report.service.js';
import { ProfileMediaService, type ProfileImageKind } from '../services/profile-media.service.js';
import { getParamId } from '../utils/params.js';
import {
  communityAdminActionParam,
  listAdminCommunitiesQuery,
  listAdminPostsQuery,
  listAdminReportsQuery,
} from '../validations/report.validation.js';
import { requireUser } from './community.controller.js';

type Handler = (req: Request, res: Response) => Promise<void>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

/** F12: báo cáo vi phạm (sinh viên gửi) và khu quản trị (`/admin/*`, chỉ ADMIN). */
export const ReportController = {
  create: handle(async (req, res) => {
    res.status(201).json(await ReportService.create(requireUser(req), req.body));
  }),
};

export const AdminController = {
  stats: handle(async (_req, res) => {
    res.status(200).json(await AdminService.stats());
  }),
  listReports: handle(async (req, res) => {
    res.status(200).json(await ReportService.list(listAdminReportsQuery.parse(req.query)));
  }),
  reviewReport: handle(async (req, res) => {
    res.status(200).json(await ReportService.review(getParamId(req.params.reportId), requireUser(req)));
  }),
  resolveReport: handle(async (req, res) => {
    res.status(200).json(await ReportService.resolve(getParamId(req.params.reportId), requireUser(req), req.body));
  }),
  rejectReport: handle(async (req, res) => {
    res.status(200).json(await ReportService.reject(getParamId(req.params.reportId), requireUser(req), req.body.note));
  }),
  listPosts: handle(async (req, res) => {
    res.status(200).json(await AdminService.listPosts(listAdminPostsQuery.parse(req.query)));
  }),
  removePost: handle(async (req, res) => {
    res.status(200).json(await AdminService.setPostRemoved(getParamId(req.params.postId), true));
  }),
  restorePost: handle(async (req, res) => {
    res.status(200).json(await AdminService.setPostRemoved(getParamId(req.params.postId), false));
  }),
  listCommunities: handle(async (req, res) => {
    res.status(200).json(await AdminService.listCommunities(listAdminCommunitiesQuery.parse(req.query)));
  }),
  changeCommunityStatus: handle(async (req, res) => {
    const action = communityAdminActionParam.parse(req.params.action);
    res.status(200).json(await AdminService.changeCommunityStatus(getParamId(req.params.communityId), action));
  }),
  userActivity: handle(async (req, res) => {
    res.status(200).json(await AdminService.userActivity(getParamId(req.params.userId)));
  }),
  removeProfileImage: (kind: ProfileImageKind) =>
    handle(async (req, res) => {
      await ProfileMediaService.adminRemove(getParamId(req.params.userId), kind);
      res.status(204).send();
    }),
};
