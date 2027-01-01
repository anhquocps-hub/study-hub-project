import type { NextFunction, Request, Response } from 'express';
import { ForbiddenError } from '../utils/errors.js';
import { isAllowedOrigin } from '../utils/origin.js';

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * BR-F01-13: chặn trang web khác mượn cookie phiên để ghi dữ liệu. CORS chỉ ngăn trang đó đọc kết quả, còn POST
 * không có body vẫn được thực hiện. Request chỉ đọc thì CORS đã đủ.
 */
export function rejectForeignOrigin(req: Request, _res: Response, next: NextFunction): void {
  if (READ_METHODS.has(req.method) || isAllowedOrigin(req.headers.origin)) return next();
  next(new ForbiddenError('Yêu cầu không đến từ trang UniSpace.').withCode('ORIGIN_NOT_ALLOWED'));
}
