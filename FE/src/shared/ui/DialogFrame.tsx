import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { useReturnFocus } from './returnFocus';
import { DialogOverlay, DialogPortal } from './shadcn/dialog';

const OTHER_LAYERS = '[role="alertdialog"], [role="dialog"], [data-sonner-toaster]';
/** Esc nhấn từ những phần tử này chỉ đóng thứ của chính nó (danh sách gợi ý, ô nháp), không đóng hộp thoại. */
const LOCAL_ESCAPE = '[aria-expanded="true"], [data-escape-local]';

interface DialogFrameProps {
  onClose: () => void;
  /** Đang xử lý: không cho đóng bằng Esc hay bấm ra ngoài. */
  isBusy?: boolean;
  /** center: hộp thoại giữa màn hình; right: ngăn trượt từ cạnh phải, cao hết màn hình. */
  placement?: 'center' | 'right';
  /** Lớp CSS của nơi dùng: kích thước, nền, bo góc... (Radix chỉ lo vị trí, khóa nền, focus). */
  className?: string;
  /** id của đoạn mô tả bên trong (nếu có), để trình đọc màn hình đọc kèm tiêu đề. */
  describedBy?: string;
  children: ReactNode;
}

/**
 * Khung hộp thoại Radix cho những hộp thoại tự vẽ header/footer theo Figma (PostFormModal, AdvancedFilterModal,
 * UserDrawer). Khóa nền, giữ focus bên trong, Esc / bấm nền mờ để đóng, đóng thì trả focus về nút đã mở.
 * Tiêu đề bọc bằng <DialogFrameTitle asChild>. Hộp thoại thông thường dùng Modal.
 */
export function DialogFrame({ onClose, isBusy = false, placement = 'center', className, describedBy, children }: DialogFrameProps) {
  const returnFocus = useReturnFocus();
  return (
    <DialogPrimitive.Root
      open
      onOpenChange={(open) => {
        if (!open && !isBusy) onClose();
      }}
    >
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          aria-describedby={describedBy}
          onCloseAutoFocus={returnFocus}
          onEscapeKeyDown={(event) => {
            const target = event.target instanceof Element ? event.target : null;
            // Popup con đang mở tự xử lý Esc (EmojiPicker...): Esc chỉ đóng popup đó.
            if (target?.closest(LOCAL_ESCAPE) || document.querySelector('[data-escape-captures]')) event.preventDefault();
          }}
          onInteractOutside={(event) => {
            const target = event.target instanceof Element ? event.target : null;
            if (target?.closest(OTHER_LAYERS)) event.preventDefault();
          }}
          className={cn(
            'tw:fixed tw:z-50 tw:outline-none tw:motion-reduce:animate-none',
            placement === 'center'
              ? 'tw:top-1/2 tw:left-1/2 tw:-translate-x-1/2 tw:-translate-y-1/2 tw:duration-150 tw:data-[state=open]:animate-in tw:data-[state=open]:fade-in-0 tw:data-[state=open]:zoom-in-95'
              : 'tw:inset-y-0 tw:right-0 tw:duration-200 tw:data-[state=open]:animate-in tw:data-[state=open]:slide-in-from-right-6 tw:data-[state=open]:fade-in-0',
            className,
          )}
        >
          {children}
        </DialogPrimitive.Content>
      </DialogPortal>
    </DialogPrimitive.Root>
  );
}

export const DialogFrameTitle = DialogPrimitive.Title;
