import { useSyncExternalStore } from 'react';

/**
 * Tín hiệu "dữ liệu quản trị vừa đổi": sau khi duyệt, gỡ, xử lý… gọi notifyAdminChanged() để
 * số trên thanh bên và trang tổng quan tải lại mà không phải F5.
 */
let version = 0;
const listeners = new Set<() => void>();

export function notifyAdminChanged() {
  version += 1;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAdminVersion(): number {
  return useSyncExternalStore(subscribe, () => version);
}
