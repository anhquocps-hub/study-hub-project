import { Link } from 'react-router';
import type { Mention } from '../model/post-schemas';
import styles from './MentionAutocomplete.module.css';

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Nội dung bài viết với "@Tên" của người được gắn thẻ thành liên kết tới trang cá nhân. */
export function ContentWithMentions({ content, mentions }: { content: string; mentions: Mention[] }) {
  if (!mentions.length) return <>{content}</>;
  const byName = new Map(mentions.map((m) => [m.fullName, m]));
  // Tên dài trước để "@Minh Anh" không bị bắt thành "@Minh".
  const names = [...byName.keys()].sort((a, b) => b.length - a.length).map(escapeRegExp);
  const parts = content.split(new RegExp(`@(${names.join('|')})`, 'g'));
  return (
    <>
      {parts.map((part, index) => {
        if (index % 2 === 0) return part;
        const person = byName.get(part);
        return person ? (
          <Link key={index} to={`/users/${person.id}`} className={styles.mention}>
            @{part}
          </Link>
        ) : (
          `@${part}`
        );
      })}
    </>
  );
}
