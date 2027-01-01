import { Router } from 'express';
import { SuggestionController } from '../controllers/suggestion.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

/** F16 — openapi tag F16. */
export const suggestionRouter = Router();

suggestionRouter.get('/suggestions/groups', authenticate, SuggestionController.groups);
suggestionRouter.get('/posts/:postId/suggested-members', authenticate, SuggestionController.members);
