import { useEffect, useState } from 'react';
import { useAsyncData, type AsyncState } from '../../../shared/hooks/use-async-data';
import { profileApi } from '../api';
import type { Profile } from '../model/profile-schemas';

type Listener = (profile: Profile) => void;
const listeners = new Set<Listener>();

/**
 * Báo hồ sơ của chính mình vừa đổi (đổi ảnh, lưu hồ sơ): mọi nơi đang dùng useProfile('me') (header, khung đăng bài,
 * trang hồ sơ) hiện bản mới ngay, không tải lại và không nháy khung chờ.
 */
export function publishMyProfile(profile: Profile) {
  listeners.forEach((listener) => listener(profile));
}

/** Tải hồ sơ; userId = 'me' cho hồ sơ của chính mình. Đổi userId thì tự tải lại. */
export function useProfile(userId: string) {
  const { state, retry } = useAsyncData(`profile:${userId}`, (signal) => profileApi.getProfile(userId, signal));
  const [latest, setLatest] = useState<Profile | null>(null);

  useEffect(() => {
    const listener: Listener = (profile) => {
      if (userId === 'me' || userId === profile.userId) setLatest(profile);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [userId]);

  const live: AsyncState<Profile> =
    state.status === 'success' && latest?.userId === state.data.userId ? { status: 'success', data: latest } : state;
  return { state: live, retry };
}
