import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatApi } from '../api';
import { TypingIndicator, typingText } from '../components/TypingIndicator';
import { useTyping } from '../hooks/useTyping';
import type { ChatEvent, ConnectionStatus } from '../model/chat-schemas';

let emit: (event: ChatEvent) => void;
let setStatus: (status: ConnectionStatus) => void;
const typing = (userId: string, on = true): ChatEvent => ({ type: 'TYPING', channelId: 'c1', userId, fullName: userId, typing: on });

function Box({ channelId = 'c1' }: { channelId?: string }) {
  const { typers, onInput } = useTyping(channelId);
  return (
    <>
      <TypingIndicator typers={typers} />
      <input aria-label="ô nhập" onChange={(event) => onInput(event.target.value)} />
    </>
  );
}
const line = () => screen.getByTestId('typing-indicator');
const type = (value: string) => fireEvent.change(screen.getByLabelText('ô nhập'), { target: { value } });

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(chatApi, 'sendTyping').mockImplementation(() => {});
  vi.spyOn(chatApi, 'subscribe').mockImplementation((...args) => {
    emit = args[1];
    setStatus = args[2]!;
    return () => true;
  });
});
afterEach(() => vi.useRealTimers());

describe('F13 — đang gõ', () => {
  it('BR-F13-04: câu chữ theo số người', () => {
    const people = ['An', 'Bình', 'Chi'].map((fullName) => ({ userId: fullName, fullName }));
    expect(typingText([])).toBe('');
    expect(typingText(people.slice(0, 1))).toBe('An đang gõ…');
    expect(typingText(people.slice(0, 2))).toBe('An và Bình đang gõ…');
    expect(typingText(people)).toBe('3 người đang gõ…');
  });

  it('BR-F13-01: gửi start tối đa 1 lần / 3 giây; xóa hết chữ thì gửi stop một lần', () => {
    render(<Box />);
    type('a');
    type('ab');
    expect(chatApi.sendTyping).toHaveBeenCalledTimes(1);
    expect(chatApi.sendTyping).toHaveBeenLastCalledWith('c1', true, expect.any(Function));
    vi.advanceTimersByTime(3000);
    type('abc');
    expect(chatApi.sendTyping).toHaveBeenCalledTimes(2);
    type('');
    expect(chatApi.sendTyping).toHaveBeenLastCalledWith('c1', false);
    type(' ');
    expect(chatApi.sendTyping).toHaveBeenCalledTimes(3);
  });

  it('server từ chối (socket chưa vào kênh xong) thì phím tiếp theo báo lại ngay, không đợi 3 giây', () => {
    vi.mocked(chatApi.sendTyping).mockImplementationOnce((_id, _typing, onRejected) => onRejected?.());
    render(<Box />);
    type('a');
    type('ab');
    expect(chatApi.sendTyping).toHaveBeenCalledTimes(2);
  });

  it('AC-F13-02: đổi kênh khi đang gõ thì báo ngừng gõ ở kênh cũ, không báo gõ ở kênh mới', () => {
    const { rerender } = render(<Box />);
    type('a');
    rerender(<Box channelId="c2" />);
    expect(vi.mocked(chatApi.sendTyping).mock.calls).toEqual([['c1', true, expect.any(Function)], ['c1', false]]);
  });

  it('AC-F13-02: mất tín hiệu thì tự ẩn sau 6 giây, nhận thêm tín hiệu thì tính lại từ đầu', () => {
    render(<Box />);
    act(() => emit(typing('An')));
    expect(line()).toHaveTextContent('An đang gõ…');
    act(() => vi.advanceTimersByTime(5000));
    act(() => emit(typing('An')));
    act(() => vi.advanceTimersByTime(5000));
    expect(line()).toHaveTextContent('An đang gõ…');
    act(() => vi.advanceTimersByTime(1000));
    expect(line()).toBeEmptyDOMElement();
  });

  it('AC-F13-02: ẩn khi nhận stop, khi tin của người đó tới, khi mất kết nối', () => {
    render(<Box />);
    act(() => emit(typing('An')));
    act(() => emit(typing('An', false)));
    expect(line()).toBeEmptyDOMElement();

    act(() => emit(typing('An')));
    act(() => emit({ type: 'MESSAGE_CREATED', message: { author: { id: 'An' } } } as ChatEvent));
    expect(line()).toBeEmptyDOMElement();

    act(() => emit(typing('An')));
    act(() => setStatus('reconnecting'));
    expect(line()).toBeEmptyDOMElement();
  });
});
