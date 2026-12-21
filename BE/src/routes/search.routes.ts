import { Router } from 'express';
import { SearchController } from '../controllers/search.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

export const searchRouter = Router();

searchRouter.get('/search', authenticate, SearchController.search);
