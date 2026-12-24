import type { ReactNode } from 'react';

/**
 * Markdown cơ bản cho tin nhắn (BR-F09-07): **đậm**, *nghiêng* / _nghiêng_, ~~gạch~~, `code`, khối ```code```,
 * [link](url) và link trần. Dựng thẳng thành React element: không có HTML thô nào được chèn vào DOM,
 * nên `<img onerror>` hiện dạng chữ. Link chỉ nhận http(s) / mailto (AC-F09-15).
 */
export function safeHref(url: string): string | null {
  const trimmed = url.trim();
  return /^(https?:\/\/|mailto:)/i.test(trimmed) ? trimmed : null;
}

const INLINE =
  /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(~~[^~\n]+~~)|(\*[^*\n]+\*|_[^_\n]+_)|(\[[^\]\n]+\]\([^)\s]+\))|(https?:\/\/[^\s<>()]+[^\s<>().,!?;:'"])/;

/** "@Tên" của người được nhắc: tô nổi trong đoạn chữ thường. */
export interface MentionMarks {
  names: string[];
  className?: string;
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function withMentions(text: string, keyPrefix: string, marks?: MentionMarks): ReactNode[] {
  const names = marks?.names.filter(Boolean) ?? [];
  if (!names.length || !text.includes('@')) return [text];
  const pattern = new RegExp(`@(${[...names].sort((a, b) => b.length - a.length).map(escapeRegExp).join('|')})`, 'gu');
  const out: ReactNode[] = [];
  let last = 0;
  let i = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) out.push(text.slice(last, match.index));
    out.push(
      <span key={`${keyPrefix}-m${i++}`} className={marks?.className}>
        {match[0]}
      </span>,
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function renderInline(text: string, keyPrefix: string, marks?: MentionMarks): ReactNode[] {
  const out: ReactNode[] = [];
  let rest = text;
  let i = 0;
  while (rest) {
    const match = INLINE.exec(rest);
    if (!match) {
      out.push(...withMentions(rest, `${keyPrefix}-${i}`, marks));
      break;
    }
    if (match.index > 0) out.push(...withMentions(rest.slice(0, match.index), `${keyPrefix}-${i}`, marks));
    const [token, code, bold, strike, italic, link, bare] = match;
    const key = `${keyPrefix}-${i++}`;
    if (code) out.push(<code key={key}>{code.slice(1, -1)}</code>);
    else if (bold) out.push(<strong key={key}>{renderInline(bold.slice(2, -2), key, marks)}</strong>);
    else if (strike) out.push(<s key={key}>{renderInline(strike.slice(2, -2), key, marks)}</s>);
    else if (italic) out.push(<em key={key}>{renderInline(italic.slice(1, -1), key, marks)}</em>);
    else if (link) {
      const [, label, url] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(link)!;
      const href = safeHref(url);
      out.push(
        href ? (
          <a key={key} href={href} target="_blank" rel="noopener noreferrer">
            {label}
          </a>
        ) : (
          <span key={key}>{label}</span>
        ),
      );
    } else if (bare) {
      out.push(
        <a key={key} href={bare} target="_blank" rel="noopener noreferrer">
          {bare}
        </a>,
      );
    }
    rest = rest.slice(match.index + token.length);
  }
  return out;
}

/** Tách khối ```code``` rồi render từng đoạn; xuống dòng giữ nguyên nhờ CSS `white-space: pre-wrap`. */
export function renderMarkdown(text: string, codeClassName?: string, marks?: MentionMarks): ReactNode[] {
  const parts = text.split(/```(?:[\w+-]*\n)?([\s\S]*?)```/g);
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <pre key={`b${index}`} className={codeClassName}>
        <code>{part.replace(/\n$/, '')}</code>
      </pre>
    ) : (
      <span key={`t${index}`}>{renderInline(part, `t${index}`, marks)}</span>
    ),
  );
}
