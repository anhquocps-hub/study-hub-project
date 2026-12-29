import { NextFunction, Request, Response } from 'express';
import { SuggestionService } from '../services/suggestion.service.js';
import { suggestionQuery } from '../validations/suggestion.validation.js';
import { requireUser } from './community.controller.js';

export const SuggestionController = {
  groups: (req: Request, res: Response, next: NextFunction) => {
    SuggestionService.groupsFor(requireUser(req), suggestionQuery.parse(req.query))
      .then((result) => res.status(200).json(result))
      .catch(next);
  },

  members: (req: Request, res: Response, next: NextFunction) => {
    SuggestionService.membersFor(String(req.params.postId), requireUser(req), suggestionQuery.parse(req.query))
      .then((result) => res.status(200).json(result))
      .catch(next);
  },
};
