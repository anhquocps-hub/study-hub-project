import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { errorHandler } from './middlewares/error.middleware.js';
import { academicRouter } from './routes/academic.routes.js';
import { adminRouter, reportRouter } from './routes/admin.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { communityRouter } from './routes/community.routes.js';
import { friendRouter } from './routes/friend.routes.js';
import { healthRouter } from './routes/health.routes.js';
import { membershipRouter } from './routes/membership.routes.js';
import { messageRouter } from './routes/message.routes.js';
import { searchRouter } from './routes/search.routes.js';
import { notificationRouter } from './routes/notification.routes.js';
import { postRouter } from './routes/post.routes.js';
import { profileRouter } from './routes/profile.routes.js';
import { schoolVerificationRouter } from './routes/school-verification.routes.js';
import { universityRouter } from './routes/university.routes.js';
import { spaceRouter } from './routes/space.routes.js';
import { suggestionRouter } from './routes/suggestion.routes.js';
import { userRouter } from './routes/user.routes.js';

export const app = express();
// Đứng sau reverse proxy thì đặt TRUST_PROXY (vd "1" hoặc "loopback") để req.ip là IP thật của người dùng
// (giới hạn đăng nhập sai BR-F01-11 dựa vào đó).
if (process.env.TRUST_PROXY) {
  const value = process.env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(value) ? Number(value) : value);
}

app.use(
  cors({
    origin: process.env.CLIENT_ORIGIN ?? 'http://localhost:5173',
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json());

// Routes
app.use(healthRouter);
app.use(authRouter);
app.use(profileRouter);
app.use(schoolVerificationRouter);
app.use(universityRouter);
app.use(academicRouter);
app.use(userRouter);
app.use(friendRouter);
app.use(communityRouter);
app.use(spaceRouter);
app.use(postRouter);
app.use(membershipRouter);
app.use(messageRouter);
app.use(searchRouter);
app.use(suggestionRouter);
app.use(notificationRouter);
app.use(reportRouter);
app.use(adminRouter);

// Centralized error handler
app.use(errorHandler);
