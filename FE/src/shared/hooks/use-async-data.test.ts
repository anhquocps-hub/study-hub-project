import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAsyncData } from './use-async-data';

/** Promise điều khiển được từ ngoài, để cho request về theo thứ tự tùy ý. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

describe('useAsyncData', () => {
  it('request cũ về sau request mới không ghi đè kết quả mới (load không tôn trọng signal)', async () => {
    const pending: Record<string, ReturnType<typeof deferred<string>>> = { a: deferred(), b: deferred() };
    const { result, rerender } = renderHook(({ key }) => useAsyncData(key, () => pending[key]!.promise), {
      initialProps: { key: 'a' },
    });
    rerender({ key: 'b' });

    await act(async () => pending.b!.resolve('kết quả b'));
    await waitFor(() => expect(result.current.state).toEqual({ status: 'success', data: 'kết quả b' }));

    await act(async () => pending.a!.resolve('kết quả a (cũ)'));
    expect(result.current.state).toEqual({ status: 'success', data: 'kết quả b' });
  });

  it('refresh tải lại ngầm: không về trạng thái loading, lỗi thì giữ dữ liệu cũ', async () => {
    const loads = [() => Promise.resolve('cũ'), () => Promise.reject(new Error('mất mạng')), () => Promise.resolve('mới')];
    const seen: string[] = [];
    const { result } = renderHook(() => {
      const value = useAsyncData('k', () => loads.shift()!());
      seen.push(value.state.status);
      return value;
    });
    await waitFor(() => expect(result.current.state).toEqual({ status: 'success', data: 'cũ' }));
    seen.length = 0;
    await act(async () => result.current.refresh());
    expect(result.current.state).toEqual({ status: 'success', data: 'cũ' });
    await act(async () => result.current.refresh());
    expect(result.current.state).toEqual({ status: 'success', data: 'mới' });
    expect(seen).not.toContain('loading');
  });
});
