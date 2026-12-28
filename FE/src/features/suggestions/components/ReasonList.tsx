import { IconCheck } from '../../../shared/ui';
import { reasonText, type MatchReason } from '../model/suggestion-schemas';
import styles from './ReasonList.module.css';

/** Các lý do được gợi ý, để người xem tự quyết định có tin gợi ý hay không (US-F16-03). */
export function ReasonList({ reasons, about }: { reasons: MatchReason[]; about?: 'group' | 'person' }) {
  return (
    <ul className={styles.list} aria-label="Lý do gợi ý">
      {reasons.map((reason) => (
        <li key={reason.type} className={styles.item}>
          <IconCheck size={16} />
          <span>{reasonText(reason, about)}</span>
        </li>
      ))}
    </ul>
  );
}
