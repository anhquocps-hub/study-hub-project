import { useId, useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, ButtonLink, Skeleton } from '../../../shared/ui';
import { useSuggestedGroups } from '../hooks/useSuggestedGroups';
import { FIT_LABELS, type MissingInfo, type SuggestedGroup } from '../model/suggestion-schemas';
import { ReasonList } from './ReasonList';
import styles from './SuggestedGroups.module.css';

const COLLAPSED = 3;
const EXPANDED = 6;

function SuggestedGroupCard({ item: { group, fit, reasons } }: { item: SuggestedGroup }) {
  return (
    <li className={styles.card}>
      <div className={styles.cardHead}>
        <Badge variant={fit === 'HIGH' ? 'success' : 'neutral'}>{FIT_LABELS[fit]}</Badge>
        <span className={styles.meta}>{group.kind === 'PROJECT' ? 'Dự án' : 'Nhóm học'}</span>
      </div>
      <h3 className={styles.name}>
        <Link to={`/posts/${group.postId}`}>{group.name}</Link>
      </h3>
      <ReasonList reasons={reasons} />
      <p className={styles.slots}>
        {group.memberCount} / {group.maxMembers} thành viên
      </p>
    </li>
  );
}

/** Hồ sơ còn trống: nói cần thêm gì và dẫn tới đúng chỗ sửa (AC-F16-10). */
function CompleteProfile({ missing }: { missing: MissingInfo[] }) {
  const needsSkills = missing.includes('SKILLS');
  const needsSubjects = missing.includes('SUBJECTS');
  const what = [needsSkills && 'kỹ năng', needsSubjects && 'môn đang học'].filter(Boolean).join(' và ');
  return (
    <div className={styles.panel}>
      <p className={styles.panelText}>Thêm {what} vào hồ sơ để UniSpace gợi ý nhóm phù hợp với bạn.</p>
      <div className={styles.panelActions}>
        {needsSkills && (
          <ButtonLink variant="secondary" to="/profile/edit">
            Thêm kỹ năng
          </ButtonLink>
        )}
        {needsSubjects && (
          <ButtonLink variant="secondary" to="/onboarding">
            Chọn môn đang học
          </ButtonLink>
        )}
      </div>
    </div>
  );
}

/** Mục "Gợi ý cho bạn" trên Bảng tin. Tự tải riêng, nên lỗi ở đây không ảnh hưởng danh sách bài (AC-F16-11). */
export function SuggestedGroups() {
  const { state, retry } = useSuggestedGroups(EXPANDED);
  const [isExpanded, setIsExpanded] = useState(false);
  const titleId = useId();
  const listId = useId();

  // Hồ sơ đủ mà không có nhóm hợp thì ẩn cả mục
  if (state.status === 'success' && state.data.items.length === 0 && state.data.missing.length === 0) return null;

  const items = state.status === 'success' ? state.data.items : [];
  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <div className={styles.header}>
        <h2 id={titleId} className={styles.title}>
          Gợi ý cho bạn
        </h2>
        {items.length > COLLAPSED && (
          <Button
            variant="ghost"
            aria-expanded={isExpanded}
            aria-controls={listId}
            onClick={() => setIsExpanded((value) => !value)}
          >
            {isExpanded ? 'Thu gọn' : 'Xem thêm'}
          </Button>
        )}
      </div>

      {state.status === 'loading' && (
        <div className={styles.grid} role="status" aria-label="Đang tải gợi ý">
          {[0, 1, 2].map((key) => (
            <div key={key} className={styles.card}>
              <Skeleton width="50%" />
              <Skeleton width="80%" />
              <Skeleton height="40px" />
            </div>
          ))}
        </div>
      )}
      {state.status === 'error' && (
        <div className={styles.panel} role="alert">
          <p className={styles.panelText}>Không tải được gợi ý. {state.message}</p>
          <Button variant="secondary" onClick={retry}>
            Thử lại
          </Button>
        </div>
      )}
      {state.status === 'success' && items.length === 0 && <CompleteProfile missing={state.data.missing} />}
      {items.length > 0 && (
        <ul id={listId} className={styles.grid}>
          {items.slice(0, isExpanded ? EXPANDED : COLLAPSED).map((item) => (
            <SuggestedGroupCard key={item.group.id} item={item} />
          ))}
        </ul>
      )}
    </section>
  );
}
