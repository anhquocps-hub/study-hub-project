import { isMockApi } from '../../../shared/lib/api-mode';

/**
 * Trang /onboarding cần BE có GET /subjects và GET/PUT /profiles/me/academic (chưa có).
 * Tạm thời chỉ bật khi auth và academic cùng chạy mock, để bước lưu cập nhật được profileCompleted.
 * Gọi API thật thì người dùng mới vẫn được đưa sang /profile/edit như trước.
 * TODO: bỏ điều kiện này khi BE xong hai API trên.
 */
export const ONBOARDING_ENABLED = isMockApi('auth') && isMockApi('academic');

export const PROFILE_SETUP_PATH = ONBOARDING_ENABLED ? '/onboarding' : '/profile/edit';
