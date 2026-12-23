// Chọn API thật hay mock theo feature 'admin' (VITE_REAL_API_FEATURES / VITE_USE_MOCK_API).
import { isMockApi } from '../../../shared/lib/api-mode';
import * as realApi from './admin-api';
import * as mockApi from './admin-api.mock';

export const adminApi = isMockApi('admin') ? mockApi : realApi;
