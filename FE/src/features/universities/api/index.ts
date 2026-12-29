import { isMockApi } from '../../../shared/lib/api-mode';
import * as realApi from './universities-api';
import * as mockApi from './universities-api.mock';

/** Đi cùng hồ sơ: bật API thật khi feature "profiles" dùng BE thật. */
export const universitiesApi = isMockApi('profiles') ? mockApi : realApi;
