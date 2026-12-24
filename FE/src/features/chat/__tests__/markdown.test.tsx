import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { markDeleted, upsertMessage, type ChatMessage } from '../hooks/useChat';
import type { Message } from '../model/chat-schemas';
import { renderMarkdown, safeHref } from '../utils/markdown';

function show(text: string) {
  return render(<div data-testid="out">{renderMarkdown(text)}</div>).getByTestId('out');
}

describe('F09 — Markdown an toàn (BR-F09-07, AC-F09-15)', () => {
  it('HTML thô hiện dạng chữ, không tạo thẻ thật', () => {
    const out = show('<img src=x onerror=alert(1)> <script>alert(1)</script>');
    expect(out.querySelector('img')).toBeNull();
    expect(out.querySelector('script')).toBeNull();
    expect(out).toHaveTextContent('<img src=x onerror=alert(1)>');
  });

  it('link javascript: không bấm được; link https mở tab mới', () => {
    const out = show('[bấm](javascript:alert(1)) và [tài liệu](https://example.com/a) và https://unispace.vn/x.');
    expect(screen.queryByRole('link', { name: 'bấm' })).toBeNull();
    expect(out).toHaveTextContent('bấm');
    const link = screen.getByRole('link', { name: 'tài liệu' });
    expect(link).toHaveAttribute('href', 'https://example.com/a');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'https://unispace.vn/x' })).toBeInTheDocument();
    expect(safeHref(' JavaScript:alert(1)')).toBeNull();
  });

  it('đậm, nghiêng, gạch, code trong dòng và khối code', () => {
    const out = show('**đậm** *nghiêng* ~~gạch~~ `x = 1`\n```sql\nSELECT * FROM t;\n```');
    expect(out.querySelector('strong')).toHaveTextContent('đậm');
    expect(out.querySelector('em')).toHaveTextContent('nghiêng');
    expect(out.querySelector('s')).toHaveTextContent('gạch');
    expect(out.querySelector('p code, span > code')).toHaveTextContent('x = 1');
    expect(out.querySelector('pre code')).toHaveTextContent('SELECT * FROM t;');
  });
});

const base = (id: string, createdAt: string, extra: Partial<Message> = {}): Message => ({
  id, channelId: 'c', clientId: null, author: { id: 'u', fullName: 'U', avatarUrl: null, universityName: null }, authorRole: null,
  content: id, attachments: [], replyTo: null, isEdited: false, isDeleted: false, pinnedAt: null, createdAt, updatedAt: createdAt, ...extra,
});
const sent = (m: Message): ChatMessage => ({ ...m, status: 'sent' });

describe('F09 — gộp tin (BR-F09-10, BR-F09-12)', () => {
  it('tin đã lưu thay tin "đang gửi" cùng clientId; nhận lại cùng id không bị lặp', () => {
    const pending: ChatMessage = { ...base('pending-x', '2026-01-01T10:00:02Z', { clientId: 'x' }), status: 'sending' };
    let list = [sent(base('a', '2026-01-01T10:00:00Z')), pending];
    const saved = base('b', '2026-01-01T10:00:01Z', { clientId: 'x' });
    list = upsertMessage(list, saved);
    list = upsertMessage(list, saved);
    expect(list.map((m) => [m.id, m.status])).toEqual([['a', 'sent'], ['b', 'sent']]);
  });

  it('tin tới muộn được chèn đúng thứ tự; tin chưa gửi được vẫn nằm cuối', () => {
    const failed: ChatMessage = { ...base('pending-y', '2026-01-01T09:00:00Z', { clientId: 'y' }), status: 'failed' };
    const list = upsertMessage([sent(base('a', '2026-01-01T10:00:00Z')), sent(base('c', '2026-01-01T10:00:02Z')), failed], base('b', '2026-01-01T10:00:01Z'));
    expect(list.map((m) => m.id)).toEqual(['a', 'b', 'c', 'pending-y']);
  });

  it('xóa tin: giữ chỗ, ẩn nội dung, tin trả lời nó hiện đã xóa', () => {
    const list = markDeleted(
      [sent(base('a', '1')), sent(base('b', '2', { replyTo: { id: 'a', authorName: 'U', excerpt: 'a', isDeleted: false } }))],
      'a',
    );
    expect(list[0]).toMatchObject({ isDeleted: true, content: '' });
    expect(list[1].replyTo).toMatchObject({ isDeleted: true, excerpt: '' });
  });
});
