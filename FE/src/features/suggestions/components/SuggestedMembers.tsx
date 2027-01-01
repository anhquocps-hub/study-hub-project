import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Avatar, Badge, Button, ButtonLink, IconCheck } from '../../../shared/ui';
import { InviteDialog, SUGGESTED_MEMBERS_ID, type Post } from '../../posts';
import { useSuggestedMembers } from '../hooks/useSuggestedMembers';
import { FIT_LABELS, type SuggestedMember } from '../model/suggestion-schemas';
import { ReasonList } from './ReasonList';
import { SUGGESTION_LIMIT, SuggestionSection } from './SuggestionSection';
import styles from './SuggestionSection.module.css';

interface SuggestedMemberCardProps {
  item: SuggestedMember;
  isInvited: boolean;
  onInvite: () => void;
}

function SuggestedMemberCard({ item: { person, fit, reasons, seekingProject }, isInvited, onInvite }: SuggestedMemberCardProps) {
  const meta = [person.cohort, person.major, person.university].filter(Boolean).join(' • ');
  return (
    <li className={styles.card}>
      <div className={styles.cardHead}>
        <Badge variant={fit === 'HIGH' ? 'success' : 'neutral'}>{FIT_LABELS[fit]}</Badge>
        {seekingProject && <Badge variant="accent">Đang tìm project</Badge>}
      </div>
      <div className={styles.person}>
        <Avatar name={person.fullName} src={person.avatarUrl} className={styles.avatar} />
        <div className={styles.personText}>
          <h3 className={styles.name}>
            <Link to={`/users/${person.id}`}>{person.fullName}</Link>
          </h3>
          {meta && <p className={styles.meta}>{meta}</p>}
        </div>
      </div>
      <ReasonList reasons={reasons} about="person" />
      <div className={styles.cardAction}>
        {/* aria-disabled thay vì disabled: đóng hộp mời thì focus vẫn về được nút này */}
        <Button
          variant="secondary"
          fullWidth
          aria-disabled={isInvited || undefined}
          className={isInvited ? styles.invited : undefined}
          aria-label={isInvited ? `Đã mời ${person.fullName}` : `Mời ${person.fullName}`}
          onClick={isInvited ? undefined : onInvite}
        >
          {isInvited && <IconCheck size={16} />}
          {isInvited ? 'Đã mời' : 'Mời'}
        </Button>
      </div>
    </li>
  );
}

/** Mục "Đồng đội phù hợp" dưới bài tuyển, chỉ dành cho chủ bài khi bài đang tuyển. */
export function SuggestedMembers({ post }: { post: Post }) {
  const { state, retry } = useSuggestedMembers(post, SUGGESTION_LIMIT);
  const [invitee, setInvitee] = useState<{ id: string; fullName: string } | null>(null);
  const [invitedIds, setInvitedIds] = useState<string[]>([]);
  const { hash, key } = useLocation();

  // Vào từ liên kết "Xem đồng đội phù hợp": mục này nằm dưới bình luận nên phải cuộn tới
  // Mỗi lần bấm chỉ cuộn một lần: danh sách tải lại sau khi duyệt người thì không kéo trang đi nữa
  const scrolledKey = useRef<string | null>(null);
  useEffect(() => {
    if (hash !== `#${SUGGESTED_MEMBERS_ID}` || state.status === 'loading' || scrolledKey.current === key) return;
    scrolledKey.current = key;
    document.getElementById(SUGGESTED_MEMBERS_ID)?.scrollIntoView({ block: 'start' });
  }, [hash, key, state.status]);

  return (
    <>
      <SuggestionSection
        id={SUGGESTED_MEMBERS_ID}
        title="Đồng đội phù hợp"
        state={state}
        onRetry={retry}
        renderItem={(item) => (
          <SuggestedMemberCard
            key={item.person.id}
            item={item}
            isInvited={invitedIds.includes(item.person.id)}
            onInvite={() => setInvitee(item.person)}
          />
        )}
        empty={
          <div className={styles.panel}>
            <p className={styles.panelText}>Chưa có sinh viên nào khớp yêu cầu của bài này. Bạn vẫn có thể tự tìm và mời.</p>
            <ButtonLink variant="secondary" to="/search?tab=people">
              Tìm người
            </ButtonLink>
          </div>
        }
      />
      {invitee && (
        <InviteDialog
          invitee={invitee}
          posts={[post]}
          onSent={() => setInvitedIds((ids) => [...ids, invitee.id])}
          onClose={() => setInvitee(null)}
        />
      )}
    </>
  );
}
