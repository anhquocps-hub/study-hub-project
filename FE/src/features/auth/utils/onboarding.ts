import { isMockApi } from '../../../shared/lib/api-mode';

/**
 * Bước lưu ở /onboarding phải cập nhật được profileCompleted của người đang đăng nhập, nên auth và academic
 * phải cùng chạy BE thật hoặc cùng chạy mock. Lệch nhau (vd auth thật, academic mock) thì lưu xong vẫn bị
 * đưa về /onboarding mãi; khi đó dùng /profile/edit như trước.
 */
export const ONBOARDING_ENABLED = isMockApi('auth') === isMockApi('academic');

export const PROFILE_SETUP_PATH = ONBOARDING_ENABLED ? '/onboarding' : '/profile/edit';
