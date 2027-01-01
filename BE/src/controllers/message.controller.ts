import { NextFunction, Request, Response } from 'express';
import { MessageService } from '../services/message.service.js';
import { getParamId } from '../utils/params.js';
import {
  listMessagesQuery,
  sendMessageSchema,
  updateMessageSchema,
  updateNotificationSettingSchema,
} from '../validations/message.validation.js';
import { NotificationSettingService, parseGroupKind } from '../services/group-notify.service.js';
import { listChannelMembers } from '../services/presence.service.js';
import { ReadService } from '../services/read.service.js';
import { markChannelReadSchema } from '../validations/read.validation.js';
import { requireUser } from './community.controller.js';

type Handler = (req: Request, res: Response) => Promise<void>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

/** F09: tin nhắn trong kênh (specs/F09-realtime-chat mục 8.1). */
export const MessageController = {
  list: handle(async (req, res) => {
    const query = listMessagesQuery.parse(req.query);
    res.status(200).json(await MessageService.list(getParamId(req.params.channelId), requireUser(req), query));
  }),
  send: handle(async (req, res) => {
    const dto = sendMessageSchema.parse(req.body ?? {});
    const { created, message } = await MessageService.send(getParamId(req.params.channelId), requireUser(req), dto);
    res.status(created ? 201 : 200).json(message);
  }),
  update: handle(async (req, res) => {
    const { content } = updateMessageSchema.parse(req.body ?? {});
    res.status(200).json(await MessageService.update(getParamId(req.params.messageId), requireUser(req), content));
  }),
  listPins: handle(async (req, res) => {
    res.status(200).json(await MessageService.listPins(getParamId(req.params.channelId), requireUser(req)));
  }),
  pin: handle(async (req, res) => {
    res.status(200).json(await MessageService.setPinned(getParamId(req.params.messageId), requireUser(req), true));
  }),
  unpin: handle(async (req, res) => {
    res.status(200).json(await MessageService.setPinned(getParamId(req.params.messageId), requireUser(req), false));
  }),
  /** Thành viên của nhóm chứa kênh, chia trực tuyến / ngoại tuyến. */
  listMembers: handle(async (req, res) => {
    res.status(200).json(await listChannelMembers(getParamId(req.params.channelId), requireUser(req)));
  }),
  /** F13: báo đã đọc tới một tin. */
  markRead: handle(async (req, res) => {
    const { messageId } = markChannelReadSchema.parse(req.body ?? {});
    res.status(200).json(await ReadService.mark(getParamId(req.params.channelId), requireUser(req), messageId));
  }),
  listReads: handle(async (req, res) => {
    res.status(200).json(await ReadService.list(getParamId(req.params.channelId), requireUser(req)));
  }),
  listNotificationSettings: handle(async (req, res) => {
    res.status(200).json(await NotificationSettingService.listMine(requireUser(req).userId));
  }),
  updateNotificationSetting: handle(async (req, res) => {
    const dto = updateNotificationSettingSchema.parse(req.body ?? {});
    const kind = parseGroupKind(getParamId(req.params.kind));
    res.status(200).json(await NotificationSettingService.update(requireUser(req).userId, kind, getParamId(req.params.groupId), dto));
  }),
  remove: handle(async (req, res) => {
    await MessageService.remove(getParamId(req.params.messageId), requireUser(req));
    res.status(204).end();
  }),
};
