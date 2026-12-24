import { cva, type VariantProps } from 'class-variance-authority';

/**
 * Kiểu nút dùng chung cho Button và ButtonLink (dựa trên button của shadcn/ui, chỉnh theo design.md §7.1).
 * Cao 40px (lg: 48px) để đủ vùng chạm; icon giữ đúng cỡ truyền vào, không bị ép về 16px.
 */
export const buttonVariants = cva(
  [
    'tw:inline-flex tw:shrink-0 tw:items-center tw:justify-center tw:gap-2 tw:rounded-md tw:border tw:border-transparent',
    'tw:font-medium tw:whitespace-nowrap tw:no-underline tw:cursor-pointer tw:select-none',
    'tw:transition-[background-color,border-color,color,box-shadow,transform] tw:duration-150 tw:ease-out',
    'tw:outline-none tw:focus-visible:ring-[3px] tw:focus-visible:ring-ring/40',
    'tw:motion-safe:active:scale-[0.98]',
    'tw:disabled:cursor-not-allowed tw:disabled:opacity-60 tw:disabled:active:scale-100',
    'tw:[&_svg]:shrink-0 tw:[&_svg]:pointer-events-none',
  ],
  {
    variants: {
      variant: {
        primary: 'tw:bg-primary tw:text-primary-foreground tw:hover:not-disabled:bg-primary-hover',
        secondary:
          'tw:border-border-strong tw:bg-secondary tw:text-secondary-foreground tw:hover:not-disabled:bg-accent',
        ghost: 'tw:text-muted-foreground tw:hover:not-disabled:bg-muted tw:hover:not-disabled:text-foreground',
        danger:
          'tw:bg-destructive tw:text-white tw:hover:not-disabled:bg-destructive/90 tw:focus-visible:ring-destructive/40',
      },
      size: {
        md: 'tw:min-h-10 tw:px-4 tw:text-sm tw:max-sm:min-h-11 tw:pointer-coarse:min-h-11',
        lg: 'tw:min-h-12 tw:px-6 tw:text-base',
      },
      fullWidth: {
        true: 'tw:w-full',
        false: '',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md', fullWidth: false },
  },
);

export type ButtonVariantProps = VariantProps<typeof buttonVariants>;
