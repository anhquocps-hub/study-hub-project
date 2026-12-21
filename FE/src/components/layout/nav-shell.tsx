import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router';
import iconCollapse from '../../assets/figma/nav-collapse.svg';
import { IconX } from '../../shared/ui';
import { AppHeader } from './AppLayout';
import styles from './AppLayout.module.css';

const COLLAPSED_KEY = 'unispace-nav-collapsed';
export const NAV_ID = 'app-nav';

interface NavShell {
  /** Máy tính: thanh trái chỉ còn icon. Không áp dụng trên màn hẹp (drawer luôn đủ chữ). */
  collapsed: boolean;
  toggleCollapsed: () => void;
  expand: () => void;
  /** Màn hẹp (< 900px): thanh trái trượt ra đè lên nội dung. */
  drawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
}

const NavShellContext = createContext<NavShell | null>(null);

/** Trạng thái khung điều hướng; null khi component nằm ngoài ShellFrame. */
export function useNavShell() {
  return useContext(NavShellContext);
}

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Khung sau đăng nhập dùng chung cho trang sinh viên và trang Admin:
 * Header + thanh trái (thu gọn được trên máy tính, thành drawer trên màn hẹp) + nội dung.
 */
export function ShellFrame({ sidebar }: { sidebar: ReactNode }) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const { pathname } = useLocation();

  const setAndSave = useCallback((value: boolean) => {
    setCollapsed(value);
    try {
      localStorage.setItem(COLLAPSED_KEY, String(value));
    } catch {
      // Không lưu được thì chỉ áp dụng cho phiên này
    }
  }, []);

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false);
    opener.current?.focus();
    opener.current = null;
  }, []);

  const openDrawer = useCallback(() => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDrawerOpen(true);
  }, []);

  // Chuyển trang thì đóng drawer (không trả focus về nút mở, vì trang mới đã nhận focus)
  useEffect(() => {
    setDrawerOpen(false);
    opener.current = null;
  }, [pathname]);

  // Drawer mở: Esc để đóng, focus vào thanh điều hướng
  useEffect(() => {
    if (!drawerOpen) return;
    document.getElementById(NAV_ID)?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeDrawer();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen, closeDrawer]);

  const value = useMemo<NavShell>(
    () => ({
      collapsed,
      toggleCollapsed: () => setAndSave(!collapsed),
      expand: () => setAndSave(false),
      drawerOpen,
      openDrawer,
      closeDrawer,
    }),
    [collapsed, drawerOpen, setAndSave, openDrawer, closeDrawer],
  );

  const shellClass = drawerOpen ? `${styles.shell} ${styles.shellDrawerOpen}` : styles.shell;

  return (
    <NavShellContext.Provider value={value}>
      {/* data-nav-collapsed: CSS của AppLayout và AdminLayout cùng đọc để thu gọn thanh trái */}
      <div className={shellClass} data-nav-collapsed={collapsed}>
        <AppHeader />
        {sidebar}
        {drawerOpen && <div className={styles.backdrop} onClick={closeDrawer} aria-hidden="true" />}
        <main className={styles.main}>
          <Outlet />
        </main>
      </div>
    </NavShellContext.Provider>
  );
}

/** Nút ở đầu thanh trái: máy tính thì thu gọn / mở rộng, màn hẹp thì đóng drawer. */
export function NavToggle() {
  const nav = useNavShell();
  if (!nav) return null;
  const label = nav.collapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng';
  return (
    <>
      <button
        type="button"
        className={`${styles.navToggle} ${styles.desktopOnly}`}
        onClick={nav.toggleCollapsed}
        aria-label={label}
        aria-expanded={!nav.collapsed}
        aria-controls={NAV_ID}
        title={label}
      >
        <img src={iconCollapse} alt="" className={nav.collapsed ? styles.flipped : undefined} />
      </button>
      <button type="button" className={`${styles.navToggle} ${styles.mobileOnly}`} onClick={nav.closeDrawer} aria-label="Đóng menu">
        <IconX size={16} />
      </button>
    </>
  );
}

/** Tooltip cho mục điều hướng khi thanh trái đang thu gọn (chỉ còn icon). */
export function useCollapsedTitle() {
  const nav = useNavShell();
  return (text: string) => (nav?.collapsed ? text : undefined);
}
