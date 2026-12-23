import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/shared/lib/utils';
import { Button } from './Button';
import { dialogSurface } from './Modal';
import { AlertDialogOverlay, AlertDialogPortal } from './shadcn/alert-dialog';

interface ConfirmDialogProps {
  title: string;
  message: string;
  /** Ghi rõ hành động, ví dụ "Xóa bài viết" — không dùng "OK". */
  confirmLabel: string;
  /** Đang thực hiện: khóa nút và không cho đóng bằng Esc. */
  isBusy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Đánh dấu vùng nhận focus khi phần tử mở hộp thoại bị gỡ (ví dụ đã xóa bình luận). Vùng cần tabIndex={-1}. */
export const FOCUS_FALLBACK_ATTR = 'data-focus-fallback';

/** Phần tử đang có focus lúc hộp thoại mở, và vùng dự phòng gần nhất của nó. */
function captureOpener() {
  const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const fallback = opener?.parentElement?.closest<HTMLElement>(`[${FOCUS_FALLBACK_ATTR}]`) ?? null;
  return { opener, fallback };
}

/**
 * Hộp thoại xác nhận hành động phá hủy (design.md §7.4), dựa trên AlertDialog của shadcn/ui (Radix):
 * khóa nền và giữ focus bên trong; focus mặc định vào "Hủy"; bấm ra ngoài không đóng.
 * Đóng thì trả focus về phần tử đã mở; nếu phần tử đó đã bị gỡ khỏi trang thì focus vào
 * vùng tổ tiên gần nhất có thuộc tính data-focus-fallback.
 */
export function ConfirmDialog({ title, message, confirmLabel, isBusy = false, error, onConfirm, onCancel }: ConfirmDialogProps) {
  const [{ opener, fallback }] = useState(captureOpener); // đọc lúc render đầu, trước khi focus chuyển vào hộp thoại
  const contentRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  // Đang xử lý thì các nút bị khóa: giữ focus ở hộp thoại thay vì rơi về <body>.
  useEffect(() => {
    if (isBusy) contentRef.current?.focus();
  }, [isBusy]);

  return (
    <AlertDialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open && !isBusy) onCancel();
      }}
    >
      <AlertDialogPortal>
        <AlertDialogOverlay />
        <AlertDialogPrimitive.Content
          ref={contentRef}
          tabIndex={-1}
          className={cn(dialogSurface, 'tw:w-[min(400px,calc(100vw-32px))] tw:p-6')}
          onEscapeKeyDown={(event) => {
            if (isBusy) event.preventDefault();
          }}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            (isBusy ? contentRef.current : cancelRef.current)?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener?.isConnected) opener.focus();
            else if (fallback?.isConnected) fallback.focus();
          }}
        >
          <AlertDialogPrimitive.Title className="tw:mb-2 tw:text-lg tw:leading-7 tw:font-semibold">{title}</AlertDialogPrimitive.Title>
          <AlertDialogPrimitive.Description className="tw:text-sm tw:text-muted-foreground">
            {message}
          </AlertDialogPrimitive.Description>
          {error && (
            <p className="tw:mt-3 tw:text-sm tw:text-destructive-text" role="alert">
              {error}
            </p>
          )}
          <div className="tw:mt-6 tw:flex tw:flex-col-reverse tw:gap-3 tw:sm:flex-row tw:sm:justify-end tw:max-sm:[&>*]:w-full">
            <Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={isBusy}>
              Hủy
            </Button>
            <Button variant="danger" onClick={onConfirm} isLoading={isBusy}>
              {confirmLabel}
            </Button>
          </div>
        </AlertDialogPrimitive.Content>
      </AlertDialogPortal>
    </AlertDialogPrimitive.Root>
  );
}
