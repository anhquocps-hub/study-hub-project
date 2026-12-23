// Class dùng chung cho ô nhập (theo Input/Textarea của shadcn/ui, chỉnh theo design.md §7.2).
// Vẫn là thẻ <input>/<textarea>/<select> gốc để register() của react-hook-form gắn thẳng vào được.

export const fieldControl = [
  'tw:w-full tw:min-w-0 tw:min-h-11 tw:rounded-md tw:border tw:border-input tw:bg-field tw:px-3',
  // 16px để trình duyệt điện thoại không tự phóng to khi chạm vào ô nhập
  'tw:text-base tw:leading-6 tw:text-foreground',
  'tw:transition-[border-color,box-shadow] tw:duration-150 tw:ease-out tw:outline-none',
  'tw:hover:not-disabled:border-border-strong',
  'tw:focus-visible:border-ring tw:focus-visible:ring-[3px] tw:focus-visible:ring-ring/25',
  'tw:aria-invalid:border-destructive tw:aria-invalid:focus-visible:ring-destructive/25',
  'tw:disabled:cursor-not-allowed tw:disabled:opacity-60',
  'tw:read-only:cursor-default tw:read-only:bg-muted tw:read-only:text-muted-foreground',
].join(' ');

/** Chừa chỗ cho icon 20px ở đầu ô. */
export const fieldWithLeading = 'tw:pl-10';
/** Chừa chỗ cho nút/biểu tượng ở cuối ô. */
export const fieldWithTrailing = 'tw:pr-12';

export const fieldLeadingIcon =
  'tw:pointer-events-none tw:absolute tw:left-3 tw:flex tw:text-subtle-foreground tw:group-focus-within:text-primary';

export const fieldTrailing = 'tw:absolute tw:right-1 tw:flex';

export const fieldErrorText = 'tw:flex tw:items-start tw:gap-1 tw:text-xs tw:leading-4 tw:text-destructive-text tw:[&_svg]:flex-none';
