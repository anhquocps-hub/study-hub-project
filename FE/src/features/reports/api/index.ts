// Chọn API thật hay mock theo feature 'reports' (VITE_REAL_API_FEATURES / VITE_USE_MOCK_API).
import { isMockApi } from '../../../shared/lib/api-mode';
import * as realReportsApi from './reports-api';
import * as mockReportsApi from './reports-api.mock';

export const reportsApi = isMockApi('reports') ? mockReportsApi : realReportsApi;
