import { CircleCheckIcon, InfoIcon, Loader2Icon, OctagonXIcon, TriangleAlertIcon } from 'lucide-react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';
import { useTheme } from '@/shared/lib/theme';

/** Vùng hiện toast (gắn một lần ở App). Theo theme sáng/tối của UniSpace, màu lấy từ token. */
const Toaster = (props: ToasterProps) => {
  const { theme } = useTheme();

  return (
    <Sonner
      theme={theme}
      className="tw:toaster tw:group"
      position="bottom-right"
      containerAriaLabel="Thông báo"
      icons={{
        success: <CircleCheckIcon className="tw:size-4 tw:text-success" />,
        info: <InfoIcon className="tw:size-4 tw:text-primary" />,
        warning: <TriangleAlertIcon className="tw:size-4 tw:text-warning" />,
        error: <OctagonXIcon className="tw:size-4 tw:text-destructive" />,
        loading: <Loader2Icon className="tw:size-4 tw:animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--color-surface-container)',
          '--normal-text': 'var(--text-primary)',
          '--normal-border': 'var(--color-border-strong)',
          '--border-radius': 'var(--radius-md)',
          fontFamily: 'var(--font-sans)',
        } as CSSProperties
      }
      {...props}
    />
  );
};

export { Toaster };
