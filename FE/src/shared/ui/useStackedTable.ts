import { useCallback, useRef } from 'react';
import './stacked-table.css';

/**
 * Bảng dữ liệu trong khung hẹp (< 740px): mỗi dòng thành một khối, mỗi ô có nhãn là tên cột.
 * Thẻ bọc bảng phải có `container-type: inline-size`.
 * Gắn ref trả về vào <table>. Hook tự chép tên cột (chữ trong <th>, hoặc data-label của <th> nếu cần
 * nhãn khác / để trống) sang data-label của từng ô, và chép lại khi dòng thay đổi.
 * Ô có colSpan (ví dụ dòng "không có kết quả") không có nhãn.
 */
export function useStackedTable() {
  const observer = useRef<MutationObserver | null>(null);

  return useCallback((table: HTMLTableElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!table) return;

    const label = () => {
      const heads = Array.from(table.querySelectorAll('thead th'), (th) => th.getAttribute('data-label') ?? th.textContent?.trim() ?? '');
      table.querySelectorAll('tbody tr').forEach((row) => {
        Array.from(row.children).forEach((cell, index) => {
          const text = cell.hasAttribute('colspan') ? '' : (heads[index] ?? '');
          if (cell.getAttribute('data-label') !== text) cell.setAttribute('data-label', text);
        });
      });
    };

    table.setAttribute('data-stacked', '');
    label();
    // Chỉ theo dõi thêm/bớt nút; việc đặt data-label không kích hoạt lại observer.
    observer.current = new MutationObserver(label);
    observer.current.observe(table, { childList: true, subtree: true });
  }, []);
}
