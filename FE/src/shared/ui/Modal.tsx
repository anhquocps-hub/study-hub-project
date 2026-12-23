import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';
import { IconX } from './Icon';
import { useReturnFocus } from './returnFocus';
import { DialogOverlay, DialogPortal } from './shadcn/dialog';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Đang xử lý: không cho đóng bằng Esc, bấm ra ngoài hay nút đóng. */
  isBusy?: boolean;
  size?: 'sm' | 'md';
}

const OTHER_LAYERS = '[role="alertdialog"], [role="dialog"], [data-sonner-toaster]';

/** Lớp khung chung của hộp thoại (shadcn/ui): căn giữa, bo góc lớn, hiện ra bằng mờ dần + phóng nhẹ. */
export const dialogSurface = [
  'tw:fixed tw:top-1/2 tw:left-1/2 tw:z-50 tw:-translate-x-1/2 tw:-translate-y-1/2',
  'tw:max-h-[calc(100dvh-32px)] tw:rounded-xl tw:border tw:border-border tw:bg-card tw:text-card-foreground tw:shadow-modal',
  'tw:outline-none tw:duration-150 tw:data-[state=open]:animate-in tw:data-[state=open]:fade-in-0 tw:data-[state=open]:zoom-in-95',
  'tw:motion-reduce:animate-none',
].join(' ');

/**
 * Hộp thoại chung dựa trên Dialog của shadcn/ui (Radix): khóa nền, giữ focus bên trong, Esc hoặc bấm ra ngoài
 * để đóng, đóng thì trả focus về phần tử đã mở. Component được gắn = đang mở; bỏ ra khỏi cây = đóng.
 */
export function Modal({ title, onClose, children, isBusy = false, size = 'md' }: ModalProps) {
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
          aria-describedby={undefined}
          onCloseAutoFocus={returnFocus}
          onInteractOutside={(event) => {
            // Bấm/focus vào hộp thoại khác (ví dụ ConfirmDialog mở chồng lên, có thể render ngoài Modal)
            // hoặc vào toast thì không tính là "ra ngoài": giữ Modal mở.
            const target = event.target instanceof Element ? event.target : null;
            if (target?.closest(OTHER_LAYERS)) event.preventDefault();
          }}
          className={cn(
            dialogSurface,
            'tw:flex tw:flex-col',
            size === 'sm' ? 'tw:w-[min(440px,calc(100vw-32px))]' : 'tw:w-[min(600px,calc(100vw-32px))]',
          )}
        >
          <header className="tw:flex tw:items-center tw:justify-between tw:gap-3 tw:border-b tw:border-border tw:px-6 tw:py-4">
            <DialogPrimitive.Title className="tw:text-lg tw:leading-[26px] tw:font-semibold">{title}</DialogPrimitive.Title>
            <button
              type="button"
              onClick={onClose}
              disabled={isBusy}
              aria-label="Đóng"
              className="tw:grid tw:size-8 tw:cursor-pointer tw:place-items-center tw:rounded-full tw:text-muted-foreground tw:transition-colors tw:outline-none tw:hover:not-disabled:bg-muted tw:hover:not-disabled:text-foreground tw:focus-visible:ring-[3px] tw:focus-visible:ring-ring/40 tw:disabled:cursor-not-allowed tw:disabled:opacity-60"
            >
              <IconX size={20} />
            </button>
          </header>
          <div className="tw:overflow-y-auto tw:px-6 tw:pt-4 tw:pb-6">{children}</div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </DialogPrimitive.Root>
  );
}
