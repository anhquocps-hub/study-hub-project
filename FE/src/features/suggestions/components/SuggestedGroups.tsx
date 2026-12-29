import { Link } from 'react-router';
import { Badge, ButtonLink } from '../../../shared/ui';
import { useSuggestedGroups } from '../hooks/useSuggestedGroups';
import { FIT_LABELS, type MissingInfo, type SuggestedGroup } from '../model/suggestion-schemas';
import { ReasonList } from './ReasonList';
import { SUGGESTION_LIMIT, SuggestionSection } from './SuggestionSection';
import styles from './SuggestionSection.module.css';

function SuggestedGroupCard({ item: { group, fit, reasons } }: { item: SuggestedGroup }) {
  return (
    <li className={`${styles.card} ${styles.cardLink}`}>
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
  const { state, retry } = useSuggestedGroups(SUGGESTION_LIMIT);
  const missing = state.status === 'success' ? state.data.missing : [];

  // Hồ sơ đủ mà không có nhóm hợp thì ẩn cả mục
  if (state.status === 'success' && state.data.items.length === 0 && missing.length === 0) return null;

  return (
    <SuggestionSection
      title="Gợi ý cho bạn"
      state={state}
      onRetry={retry}
      renderItem={(item) => <SuggestedGroupCard key={item.group.id} item={item} />}
      empty={<CompleteProfile missing={missing} />}
    />
  );
}
