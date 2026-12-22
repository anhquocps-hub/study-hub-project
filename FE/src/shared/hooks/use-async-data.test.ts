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
});
