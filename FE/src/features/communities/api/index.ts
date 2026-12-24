import { isMockApi } from '../../../shared/lib/api-mode';
import * as realApi from './communities-api';
import * as mockApi from './communities-api.mock';

export const communitiesApi = isMockApi('communities') ? mockApi : realApi;
export type { CommunityQuery, MemberQuery } from './communities-api';
