import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import {
  ProfileMediaService,
  toProfileImageError,
  uploadProfileImage,
  type ProfileImageKind,
} from '../services/profile-media.service.js';
import { ProfileService } from '../services/profile.service.js';
import { UnauthorizedError } from '../utils/errors.js';

export class ProfileController {
  static async getProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawParam = req.params.userId;
      const paramId = Array.isArray(rawParam) ? rawParam[0] : rawParam;
      let targetUserId: string;

      if (!paramId || paramId === 'me') {
        if (!req.user) {
          throw new UnauthorizedError('Vui lòng đăng nhập để xem thông tin cá nhân.');
        }
        targetUserId = req.user.userId;
      } else {
        targetUserId = paramId;
      }

      const currentUserId = req.user?.userId;
      const isAdmin = req.user?.role === Role.ADMIN;

      const profile = await ProfileService.getProfile(targetUserId, currentUserId, isAdmin);
      res.status(200).json(profile);
    } catch (error) {
      next(error);
    }
  }

  static async updateMyProfile(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new UnauthorizedError();
      }

      const updated = await ProfileService.updateMyProfile(req.user.userId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  }

  /** PUT /profiles/me/avatar|cover (multipart, trường `file`): đặt ảnh mới, trả hồ sơ đã cập nhật. */
  static setImage(kind: ProfileImageKind) {
    return (req: Request, res: Response, next: NextFunction): void => {
      uploadProfileImage(req, res, (error: unknown) => {
        if (error) return next(toProfileImageError(error));
        const userId = req.user!.userId;
        ProfileMediaService.set(userId, kind, req.file)
          .then(() => ProfileService.getProfile(userId, userId))
          .then((profile) => res.status(200).json(profile))
          .catch(next);
      });
    };
  }

  /** DELETE /profiles/me/avatar|cover: gỡ ảnh, trả hồ sơ đã cập nhật. */
  static removeImage(kind: ProfileImageKind) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        const userId = req.user!.userId;
        await ProfileMediaService.remove(userId, kind);
        res.status(200).json(await ProfileService.getProfile(userId, userId));
      } catch (error) {
        next(error);
      }
    };
  }
}
