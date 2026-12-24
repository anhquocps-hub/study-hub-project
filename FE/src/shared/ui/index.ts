// Component dùng chung, không phụ thuộc feature nào.
// Phần lớn dựng trên shadcn/ui (mã gốc trong ./shadcn); feature import từ đây, không import thẳng ./shadcn.
export { Alert } from './Alert';
export { Avatar } from './Avatar';
export { Badge } from './Badge';
export { Button } from './Button';
export { ButtonLink } from './ButtonLink';
export { buttonVariants } from './button-variants';
export { Card } from './Card';
export { Checkbox } from './Checkbox';
export { EmptyState } from './EmptyState';
export { ErrorState } from './ErrorState';
export * from './Icon';
export { PasswordField } from './PasswordField';
export { SelectField, type SelectOption } from './SelectField';
export { Skeleton } from './Skeleton';
export { TextArea } from './TextArea';
export { TextField, type TextFieldProps } from './TextField';
export { ThemeToggle } from './ThemeToggle';
export { ConfirmDialog, FOCUS_FALLBACK_ATTR } from './ConfirmDialog';
export { INERT_PROPS } from './inert';
export { EmojiPicker, COMMON_EMOJIS } from './EmojiPicker';
export { Modal } from './Modal';

// Thành phần shadcn/ui dùng thẳng (không cần lớp bọc riêng).
export {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './shadcn/dropdown-menu';
export { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger } from './shadcn/sheet';
export { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from './shadcn/table';
export { Tabs, TabsContent, TabsList, TabsTrigger } from './shadcn/tabs';
export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './shadcn/tooltip';
export { Toaster } from './shadcn/sonner';
/** Hiện toast: toast.success('Đã gửi báo cáo'), toast.error(...). Vùng hiện toast gắn sẵn ở App. */
export { toast } from 'sonner';
export { useStackedTable } from './useStackedTable';
export { DialogFrame, DialogFrameTitle } from './DialogFrame';
export { IconActionButton } from './IconActionButton';
