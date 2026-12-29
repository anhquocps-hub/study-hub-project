import { useSyncExternalStore } from 'react';

function subscribe(listener: () => void) {
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
}

/** true khi tab này đang hiển thị; false khi người dùng ở tab khác hoặc thu nhỏ cửa sổ. */
export function useDocumentVisible() {
  return useSyncExternalStore(subscribe, () => document.visibilityState === 'visible');
}
