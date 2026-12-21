import { NextFunction, Request, Response } from 'express';
import { SearchService } from '../services/search.service.js';
import { searchQuery } from '../validations/search.validation.js';
import { requireUser } from './community.controller.js';

export const SearchController = {
  search: (req: Request, res: Response, next: NextFunction) => {
    SearchService.search(requireUser(req), searchQuery.parse(req.query))
      .then((page) => res.status(200).json(page))
      .catch(next);
  },
};
