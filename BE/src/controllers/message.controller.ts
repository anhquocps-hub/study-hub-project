import { NextFunction, Request, Response } from 'express';
import { MessageService } from '../services/message.service.js';
import { getParamId } from '../utils/params.js';
import { listMessagesQuery, sendMessageSchema, updateMessageSchema } from '../validations/message.validation.js';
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
  remove: handle(async (req, res) => {
    await MessageService.remove(getParamId(req.params.messageId), requireUser(req));
    res.status(204).end();
  }),
};
