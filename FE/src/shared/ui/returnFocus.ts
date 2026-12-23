import { useState } from 'react';

/** Đánh dấu vùng nhận focus khi phần tử mở hộp thoại bị gỡ (ví dụ đã xóa bình luận). Vùng cần tabIndex={-1}. */
export const FOCUS_FALLBACK_ATTR = 'data-focus-fallback';

/** Phần tử đang có focus lúc hộp thoại mở, và vùng dự phòng gần nhất của nó. */
function captureOpener() {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const fallback = opener?.parentElement?.closest<HTMLElement>(`[${FOCUS_FALLBACK_ATTR}]`) ?? null;
  return { opener, fallback };
}

/**
 * Trả focus về phần tử đã mở hộp thoại khi hộp thoại đóng. Radix chỉ tự trả focus về <Dialog.Trigger>;
 * hộp thoại của dự án mở bằng state/URL (không có Trigger) nên phải tự làm.
 * Gọi trong render của hộp thoại (đọc focus lúc render đầu, trước khi focus chuyển vào trong);
 * truyền kết quả vào onCloseAutoFocus của Content. Nếu phần tử mở đã bị gỡ, focus vào vùng data-focus-fallback.
 */
export function useReturnFocus() {
  const [{ opener, fallback }] = useState(captureOpener);
  return (event: Event) => {
    event.preventDefault();
    if (opener?.isConnected) opener.focus();
    else if (fallback?.isConnected) fallback.focus();
  };
}
