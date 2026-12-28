import { isMockApi } from '../../../shared/lib/api-mode';
import * as realApi from './suggestions-api';
import * as mockApi from './suggestions-api.mock';

export const suggestionsApi = isMockApi('suggestions') ? mockApi : realApi;
