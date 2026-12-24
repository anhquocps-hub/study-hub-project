import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Avatar } from '../../../shared/ui';
import { postsApi } from '../api';
import { shortUniversityName, type MentionCandidate } from '../model/post-schemas';
import styles from '../components/MentionAutocomplete.module.css';

/** "@…" ngay trước con trỏ: @ đứng đầu dòng hoặc sau khoảng trắng, tên tối đa 30 ký tự, không xuống dòng. */
const TRIGGER = /(?:^|\s)@([^\s@][^@\n]{0,29})$/u;

interface ActiveQuery {
  /** Vị trí dấu @ trong nội dung. */
  start: number;
  query: string;
}

interface Options {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  /** Thay đoạn [start, end) bằng text rồi đặt con trỏ sau đó. */
  onPick: (person: MentionCandidate, range: { start: number; end: number }) => void;
  /** Nguồn gợi ý; mặc định tìm mọi người dùng (bài viết). Chat truyền danh sách thành viên nhóm. */
  search?: (query: string, signal: AbortSignal) => Promise<MentionCandidate[]>;
  /** Nhãn của danh sách gợi ý cho trình đọc màn hình. */
  label?: string;
}

/**
 * Gõ @tên trong ô nội dung → gợi ý người để gắn thẻ.
 * Mũi tên lên/xuống để chọn, Enter hoặc Tab để gắn, Esc để đóng (không đóng popup bài viết).
 */
export function useMentionAutocomplete({ textareaRef, onPick, search = postsApi.searchMentionUsers, label = 'Gợi ý người để gắn thẻ' }: Options) {
  const searchRef = useRef(search);
  useEffect(() => {
    searchRef.current = search;
  });
  const [active, setActive] = useState<ActiveQuery | null>(null);
  const [results, setResults] = useState<MentionCandidate[]>([]);
  const [highlight, setHighlight] = useState(0);
  const listId = useId();
  const dismissedAt = useRef<number | null>(null);

  /** Gọi sau mỗi lần gõ hoặc di chuyển con trỏ. */
  const update = useCallback(() => {
    const el = textareaRef.current;
    if (!el || el.selectionStart !== el.selectionEnd) return setActive(null);
    const match = TRIGGER.exec(el.value.slice(0, el.selectionStart));
    if (!match) {
      dismissedAt.current = null;
      return setActive(null);
    }
    const start = el.selectionStart - match[1].length - 1;
    if (dismissedAt.current === start) return; // đã bấm Esc ở @ này
    setActive((prev) => (prev?.start === start && prev.query === match[1] ? prev : { start, query: match[1] }));
  }, [textareaRef]);

  useEffect(() => {
    if (!active) {
      setResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchRef
        .current(active.query, controller.signal)
        .then((items) => {
          setResults(items);
          setHighlight(0);
        })
        .catch(() => {
          if (!controller.signal.aborted) setResults([]);
        });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [active]);

  const isOpen = active !== null && results.length > 0;

  const pick = (person: MentionCandidate) => {
    if (!active) return;
    onPick(person, { start: active.start, end: active.start + 1 + active.query.length });
    setActive(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!isOpen) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setHighlight((i) => (i + step + results.length) % results.length);
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      pick(results[highlight]);
    } else if (event.key === 'Escape') {
      event.preventDefault(); // không để <dialog> đóng theo
      event.stopPropagation();
      dismissedAt.current = active.start;
      setActive(null);
    }
  };

  const optionId = (index: number) => `${listId}-${index}`;

  return {
    update,
    onKeyDown,
    close: () => setActive(null),
    /** Gắn vào textarea cho trình đọc màn hình. */
    inputProps: {
      role: 'combobox' as const,
      'aria-autocomplete': 'list' as const,
      'aria-expanded': isOpen,
      'aria-controls': isOpen ? listId : undefined,
      'aria-activedescendant': isOpen ? optionId(highlight) : undefined,
    },
    menu: isOpen ? (
      <ul id={listId} role="listbox" aria-label={label} className={styles.menu}>
        {results.map((person, index) => (
          <li
            key={person.id}
            id={optionId(index)}
            role="option"
            aria-selected={index === highlight}
            className={index === highlight ? `${styles.option} ${styles.active}` : styles.option}
            // mousedown thay cho click: không làm textarea mất focus trước khi chọn
            onMouseDown={(event) => {
              event.preventDefault();
              pick(person);
            }}
            onMouseEnter={() => setHighlight(index)}
          >
            <Avatar name={person.fullName} src={person.avatarUrl} className={styles.avatar} />
            <span className={styles.name}>{person.fullName}</span>
            {person.universityName && <span className={styles.meta}>{shortUniversityName(person.universityName)}</span>}
          </li>
        ))}
      </ul>
    ) : null,
  };
}
