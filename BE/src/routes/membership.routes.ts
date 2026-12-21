import { Router } from 'express';
import { MembershipController as C } from '../controllers/membership.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';

/** F07 — openapi tag F07. */
export const membershipRouter = Router();

membershipRouter.post('/posts/:postId/join-requests', authenticate, C.createJoinRequest);
membershipRouter.get('/posts/:postId/join-requests', authenticate, C.listJoinRequestsOfPost);
membershipRouter.delete('/posts/:postId/join-requests/me', authenticate, C.cancelMyJoinRequest);
membershipRouter.get('/me/join-requests', authenticate, C.listMyJoinRequests);
membershipRouter.post('/join-requests/:requestId/accept', authenticate, C.acceptJoinRequest);
membershipRouter.post('/join-requests/:requestId/reject', authenticate, C.rejectJoinRequest);

membershipRouter.post('/posts/:postId/invitations', authenticate, C.createInvitation);
membershipRouter.delete('/invitations/:invitationId', authenticate, C.cancelInvitation);
membershipRouter.get('/me/invitations', authenticate, C.listMyInvitations);
membershipRouter.post('/invitations/:invitationId/accept', authenticate, C.acceptInvitation);
membershipRouter.post('/invitations/:invitationId/decline', authenticate, C.declineInvitation);
