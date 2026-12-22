import { isMockApi } from '../../../shared/lib/api-mode';
import * as mockApi from './notifications-api.mock';
import * as realApi from './notifications-api';

export const notificationsApi = isMockApi('notifications') ? mockApi : realApi;
