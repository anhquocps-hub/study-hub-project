import { isMockApi } from '../../../shared/lib/api-mode';
import * as realApi from './school-verification-api';
import * as mockApi from './school-verification-api.mock';

/** Xác minh trường đi cùng hồ sơ: bật API thật khi feature "profiles" dùng BE thật. */
export const schoolVerificationApi = isMockApi('profiles') ? mockApi : realApi;
