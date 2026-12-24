// Chọn API thật hay mock theo feature 'posts' (VITE_REAL_API_FEATURES / VITE_USE_MOCK_API).
import { isMockApi } from '../../../shared/lib/api-mode';
import { postTypeSchema, type PostType } from '../model/post-schemas';
import * as realCommentsApi from './comments-api';
import * as mockCommentsApi from './comments-api.mock';
import * as realMembershipApi from './membership-api';
import * as mockMembershipApi from './membership-api.mock';
import * as realPostsApi from './posts-api';
import * as mockPostsApi from './posts-api.mock';
import * as realUploadsApi from './uploads-api';
import * as mockUploadsApi from './uploads-api.mock';

const useMock = isMockApi('posts');

export const postsApi = useMock ? mockPostsApi : realPostsApi;
export const commentsApi = useMock ? mockCommentsApi : realCommentsApi;
export const uploadsApi = useMock ? mockUploadsApi : realUploadsApi;
export const membershipApi = useMock ? mockMembershipApi : realMembershipApi;

/** Từ F05 cả BE thật và mock đều nhận đủ 5 loại bài. */
export const SUPPORTED_POST_TYPES: readonly PostType[] = postTypeSchema.options;

export type { PostQuery, ShareTarget } from './posts-api';
export type { CommentQuery } from './comments-api';
