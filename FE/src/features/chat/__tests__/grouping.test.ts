import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '../hooks/useChat';
import { continuesGroup } from '../components/MessageItem';

const msg = (author: string, at: string, extra: Partial<ChatMessage> = {}) =>
  ({ id: `${author}-${at}`, author: { id: author, fullName: author, avatarUrl: null }, createdAt: `2026-12-23T${at}:00.000Z`, replyTo: null, ...extra }) as unknown as ChatMessage;

describe('gộp tin liên tiếp', () => {
  it('cùng người, cách ≤ 5 phút thì gộp', () => {
    expect(continuesGroup(msg('a', '10:00'), msg('a', '10:05'))).toBe(true);
  });
  it('không gộp: tin đầu, khác người, quá 5 phút, hoặc tin trả lời', () => {
    expect(continuesGroup(undefined, msg('a', '10:00'))).toBe(false);
    expect(continuesGroup(msg('a', '10:00'), msg('b', '10:01'))).toBe(false);
    expect(continuesGroup(msg('a', '10:00'), msg('a', '10:06'))).toBe(false);
    expect(continuesGroup(msg('a', '10:00'), msg('a', '10:01', { replyTo: { id: 'x' } as ChatMessage['replyTo'] }))).toBe(false);
  });
});
