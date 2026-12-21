/**
 * Danh sách nhóm (Space) của người dùng vừa đổi: được nhận vào nhóm (F07), rời nhóm (F08)…
 * Thanh bên trái nghe sự kiện này để tải lại, các feature không phải import lẫn nhau.
 */
const ROOMS_CHANGED = 'unispace:rooms-changed';

export function notifyRoomsChanged() {
  window.dispatchEvent(new Event(ROOMS_CHANGED));
}

export function onRoomsChanged(listener: () => void): () => void {
  window.addEventListener(ROOMS_CHANGED, listener);
  return () => window.removeEventListener(ROOMS_CHANGED, listener);
}
