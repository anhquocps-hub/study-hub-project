import { NextFunction, Request, Response } from 'express';
import { CommentService } from '../services/comment.service.js';
import { findVisiblePost, loadViewer, PostService } from '../services/post.service.js';
import { RecruitmentService } from '../services/recruitment.service.js';
import { toUploadError, uploadSingle, UploadService } from '../services/upload.service.js';
import { getParamId } from '../utils/params.js';
import { listCommentsQuery, listPostsQuery, listSavedPostsQuery, sharePostSchema } from '../validations/post.validation.js';
import { MessageService } from '../services/message.service.js';
import { requireUser } from './community.controller.js';

/** Bài phải còn và người gọi được xem; không thì 404 (BR-F04-06). */
const canSee = (actor: ReturnType<typeof requireUser>) => async (postId: string) =>
  findVisiblePost(postId, await loadViewer(actor));

type Handler = (req: Request, res: Response) => Promise<void>;

/** Gói handler async: lỗi nào cũng chuyển cho errorHandler. */
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

export const PostController = {
  list: handle(async (req, res) => {
    res.status(200).json(await PostService.list(requireUser(req), listPostsQuery.parse(req.query)));
  }),
  create: handle(async (req, res) => {
    res.status(201).json(await PostService.create(requireUser(req), req.body));
  }),
  get: handle(async (req, res) => {
    res.status(200).json(await PostService.get(getParamId(req.params.postId), requireUser(req)));
  }),
  update: handle(async (req, res) => {
    res.status(200).json(await PostService.update(getParamId(req.params.postId), requireUser(req), req.body));
  }),
  remove: handle(async (req, res) => {
    await PostService.remove(getParamId(req.params.postId), requireUser(req));
    res.status(204).send();
  }),
  toggleLike: handle(async (req, res) => {
    res.status(200).json(await PostService.toggleLike(getParamId(req.params.postId), requireUser(req)));
  }),
  save: handle(async (req, res) => {
    res.status(200).json(await PostService.setSaved(getParamId(req.params.postId), requireUser(req), true));
  }),
  unsave: handle(async (req, res) => {
    res.status(200).json(await PostService.setSaved(getParamId(req.params.postId), requireUser(req), false));
  }),
  listSaved: handle(async (req, res) => {
    res.status(200).json(await PostService.listSaved(requireUser(req), listSavedPostsQuery.parse(req.query)));
  }),
  share: handle(async (req, res) => {
    const dto = sharePostSchema.parse(req.body ?? {});
    res.status(201).json(await MessageService.sharePost(getParamId(req.params.postId), requireUser(req), dto));
  }),

  updateRecruitment: handle(async (req, res) => {
    const actor = requireUser(req);
    const postId = getParamId(req.params.postId);
    await RecruitmentService.update(postId, actor, req.body, canSee(actor));
    res.status(200).json(await PostService.get(postId, actor));
  }),
  closeRecruitment: handle(async (req, res) => {
    const actor = requireUser(req);
    res.status(200).json(await RecruitmentService.close(getParamId(req.params.postId), actor, canSee(actor)));
  }),
  reopenRecruitment: handle(async (req, res) => {
    const actor = requireUser(req);
    res.status(200).json(await RecruitmentService.reopen(getParamId(req.params.postId), actor, canSee(actor)));
  }),

  listComments: handle(async (req, res) => {
    const query = listCommentsQuery.parse(req.query);
    res.status(200).json(await CommentService.list(getParamId(req.params.postId), requireUser(req), query));
  }),
  createComment: handle(async (req, res) => {
    res.status(201).json(await CommentService.create(getParamId(req.params.postId), requireUser(req), req.body));
  }),
  getComment: handle(async (req, res) => {
    res.status(200).json(await CommentService.get(getParamId(req.params.commentId), requireUser(req)));
  }),
  updateComment: handle(async (req, res) => {
    const id = getParamId(req.params.commentId);
    res.status(200).json(await CommentService.update(id, requireUser(req), req.body.content));
  }),
  pinComment: handle(async (req, res) => {
    res.status(200).json(await CommentService.setPinned(getParamId(req.params.commentId), requireUser(req), true));
  }),
  unpinComment: handle(async (req, res) => {
    res.status(200).json(await CommentService.setPinned(getParamId(req.params.commentId), requireUser(req), false));
  }),
  removeComment: handle(async (req, res) => {
    await CommentService.remove(getParamId(req.params.commentId), requireUser(req));
    res.status(204).send();
  }),

  upload: (req: Request, res: Response, next: NextFunction) => {
    uploadSingle(req, res, (error: unknown) => {
      if (error) return next(toUploadError(error));
      UploadService.save(requireUser(req).userId, req.file)
        .then((attachment) => res.status(201).json(attachment))
        .catch(next);
    });
  },
};
