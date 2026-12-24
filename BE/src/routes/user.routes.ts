import { Router } from 'express';
import { Role } from '@prisma/client';
import { UserController } from '../controllers/user.controller.js';
import { authenticate, authorize } from '../middlewares/auth.middleware.js';

export const userRouter = Router();

userRouter.get('/users', authenticate, authorize(Role.ADMIN), UserController.listUsers);
// Đặt trước /users/:id để "search" không bị hiểu là id.
userRouter.get('/users/search', authenticate, UserController.searchUsers);
// Trả email, MSSV và trạng thái tài khoản: chỉ dành cho trang quản trị (BR-F02-03, AC-F02-12).
userRouter.get('/users/:id', authenticate, authorize(Role.ADMIN), UserController.getUserById);
userRouter.patch('/users/:id/status', authenticate, authorize(Role.ADMIN), UserController.updateStatus);
userRouter.patch('/users/:id/role', authenticate, authorize(Role.ADMIN), UserController.updateRole);
