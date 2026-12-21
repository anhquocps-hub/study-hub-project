import { useTheme } from '../lib/theme';
import { IconMoon, IconSun } from './Icon';

interface ThemeToggleProps {
  className?: string;
}

/** Nút chuyển theme sáng / tối. Nhãn nói việc sẽ làm khi bấm. */
export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, toggle } = useTheme();
  const label = theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng';
  return (
    <button type="button" className={className} onClick={toggle} aria-label={label} title={label}>
      {theme === 'light' ? <IconMoon /> : <IconSun />}
    </button>
  );
}
