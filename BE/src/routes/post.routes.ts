import express, { Router } from 'express';
import { PostController } from '../controllers/post.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { validateBody } from '../middlewares/validate.middleware.js';
import { UPLOAD_DIR } from '../services/upload.service.js';
import {
  createCommentSchema,
  createPostSchema,
  updateCommentSchema,
  updatePostSchema,
} from '../validations/post.validation.js';
import { updateRecruitmentSchema } from '../validations/recruitment.validation.js';

export const postRouter = Router();

postRouter.get('/posts', authenticate, PostController.list);
postRouter.get('/me/saved-posts', authenticate, PostController.listSaved);
postRouter.post('/posts', authenticate, validateBody(createPostSchema), PostController.create);
postRouter.get('/posts/:postId', authenticate, PostController.get);
postRouter.patch('/posts/:postId', authenticate, validateBody(updatePostSchema), PostController.update);
postRouter.delete('/posts/:postId', authenticate, PostController.remove);
postRouter.post('/posts/:postId/like', authenticate, PostController.toggleLike);
postRouter.put('/posts/:postId/save', authenticate, PostController.save);
postRouter.delete('/posts/:postId/save', authenticate, PostController.unsave);
postRouter.post('/posts/:postId/share', authenticate, PostController.share);

postRouter.patch(
  '/posts/:postId/recruitment',
  authenticate,
  validateBody(updateRecruitmentSchema),
  PostController.updateRecruitment,
);
postRouter.post('/posts/:postId/recruitment/close', authenticate, PostController.closeRecruitment);
postRouter.post('/posts/:postId/recruitment/reopen', authenticate, PostController.reopenRecruitment);

postRouter.get('/posts/:postId/comments', authenticate, PostController.listComments);
postRouter.post('/posts/:postId/comments', authenticate, validateBody(createCommentSchema), PostController.createComment);
postRouter.get('/comments/:commentId', authenticate, PostController.getComment);
postRouter.patch('/comments/:commentId', authenticate, validateBody(updateCommentSchema), PostController.updateComment);
postRouter.delete('/comments/:commentId', authenticate, PostController.removeComment);
postRouter.put('/comments/:commentId/pin', authenticate, PostController.pinComment);
postRouter.delete('/comments/:commentId/pin', authenticate, PostController.unpinComment);

postRouter.post('/uploads', authenticate, PostController.upload);

/**
 * File đã upload. Tên file là uuid nên khó đoán; nosniff để trình duyệt không chạy file như HTML,
 * và file không phải ảnh luôn tải xuống thay vì mở trong tab.
 */
postRouter.use(
  '/files',
  express.static(UPLOAD_DIR, {
    fallthrough: false,
    immutable: true,
    maxAge: '7d',
    setHeaders: (res, filePath) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
      if (!/\.(jpe?g|png|webp|gif)$/i.test(filePath)) res.setHeader('Content-Disposition', 'attachment');
    },
  }),
);
