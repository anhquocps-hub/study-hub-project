import { isMockApi } from '../../../shared/lib/api-mode';
import * as realApi from './search-api';
import * as mockApi from './search-api.mock';

export const searchApi = isMockApi('search') ? mockApi : realApi;
export { PAGE_SIZE, type SearchQuery } from './search-api';
