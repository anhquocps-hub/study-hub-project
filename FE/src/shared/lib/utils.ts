import { clsx, type ClassValue } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// Tailwind dùng tiền tố "tw" (xem app/styles/tailwind.css): tailwind-merge cần biết để gộp đúng class.
const twMerge = extendTailwindMerge({ prefix: 'tw' });

/** Gộp className; class Tailwind trùng vai trò thì class đứng sau thắng (tw:px-2 + tw:px-4 → tw:px-4). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
