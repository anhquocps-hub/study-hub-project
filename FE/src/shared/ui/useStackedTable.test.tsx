import { act, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { useStackedTable } from './useStackedTable';

function Table() {
  const ref = useStackedTable();
  const [rows, setRows] = useState(['An']);
  return (
    <>
      <button type="button" onClick={() => setRows((r) => [...r, 'Bình'])}>
        Thêm
      </button>
      <table ref={ref}>
        <thead>
          <tr>
            <th>Tên</th>
            <th>
              <span>Ngày tạo</span>
            </th>
            <th data-label="">Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((name) => (
            <tr key={name}>
              <td>{name}</td>
              <td>hôm nay</td>
              <td>
                <button type="button">Khóa {name}</button>
              </td>
            </tr>
          ))}
          <tr>
            <td colSpan={3}>Hết</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

describe('useStackedTable', () => {
  it('gắn tên cột vào từng ô, kể cả dòng thêm sau; ô colSpan và cột data-label="" để trống', async () => {
    render(<Table />);
    expect(screen.getByText('An')).toHaveAttribute('data-label', 'Tên');
    expect(screen.getAllByText('hôm nay')[0]).toHaveAttribute('data-label', 'Ngày tạo');
    expect(screen.getByRole('button', { name: 'Khóa An' }).parentElement).toHaveAttribute('data-label', '');
    expect(screen.getByText('Hết')).toHaveAttribute('data-label', '');
    expect(screen.getByRole('table')).toHaveAttribute('data-stacked');

    await act(async () => screen.getByRole('button', { name: 'Thêm' }).click());
    await act(async () => {}); // MutationObserver chạy ở microtask
    expect(screen.getByText('Bình')).toHaveAttribute('data-label', 'Tên');
  });
});
