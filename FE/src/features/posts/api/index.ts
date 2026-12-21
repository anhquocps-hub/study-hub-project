// Chọn API thật hay mock theo feature 'posts' (VITE_REAL_API_FEATURES / VITE_USE_MOCK_API).
import { isMockApi } from '../../../shared/lib/api-mode';
import { postTypeSchema, type PostType } from '../model/post-schemas';
import * as realCommentsApi from './comments-api';
import * as mockCommentsApi from './comments-api.mock';
import * as realPostsApi from './posts-api';
import * as mockPostsApi from './posts-api.mock';
import * as realUploadsApi from './uploads-api';
import * as mockUploadsApi from './uploads-api.mock';

const useMock = isMockApi('posts');

export const postsApi = useMock ? mockPostsApi : realPostsApi;
export const commentsApi = useMock ? mockCommentsApi : realCommentsApi;
export const uploadsApi = useMock ? mockUploadsApi : realUploadsApi;

/** BE thật mới nhận bài thường và câu hỏi; bài tuyển (FIND_*) có ở F05. Mock giữ đủ 5 loại. */
export const SUPPORTED_POST_TYPES: readonly PostType[] = useMock
  ? postTypeSchema.options
  : ['GENERAL', 'QUESTION'];

export type { PostQuery } from './posts-api';
export type { CommentQuery } from './comments-api';
