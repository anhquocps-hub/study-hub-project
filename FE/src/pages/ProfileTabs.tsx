import type { KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router';
import { ProfileDetails, type Profile } from '../features/profiles';
import { ProfilePostList } from './ProfilePostList';
import styles from './ProfilePage.module.css';

type Tab = 'about' | 'posts' | 'saved';
const LABELS: Record<Tab, string> = { about: 'Giới thiệu', posts: 'Bài viết', saved: 'Đã lưu' };

/**
 * Tab của hồ sơ: Giới thiệu | Bài viết, thêm "Đã lưu" khi là hồ sơ của chính mình (chỉ mình thấy).
 * Tab đang mở nằm trên URL (?tab=posts|saved) để chia sẻ link và nút quay lại hoạt động đúng.
 */
export function ProfileTabs({ profile, isOwner }: { profile: Profile; isOwner: boolean }) {
  const [params, setParams] = useSearchParams();
  const tabs: Tab[] = isOwner ? ['about', 'posts', 'saved'] : ['about', 'posts'];
  const fromUrl = params.get('tab') as Tab | null;
  const tab: Tab = fromUrl && tabs.includes(fromUrl) ? fromUrl : 'about';

  const select = (next: Tab) =>
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === 'about') out.delete('tab');
        else out.set('tab', next);
        return out;
      },
      { replace: true },
    );

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = tabs.indexOf(tab);
    const next =
      event.key === 'ArrowRight'
        ? tabs[(index + 1) % tabs.length]
        : event.key === 'ArrowLeft'
          ? tabs[(index - 1 + tabs.length) % tabs.length]
          : event.key === 'Home'
            ? tabs[0]
            : event.key === 'End'
              ? tabs[tabs.length - 1]
              : null;
    if (!next) return;
    event.preventDefault();
    select(next);
    document.getElementById(`profile-tab-${next}`)?.focus();
  };

  return (
    <>
      <div className={styles.tabs} role="tablist" aria-label="Nội dung hồ sơ">
        {tabs.map((t) => (
          <button
            key={t}
            id={`profile-tab-${t}`}
            type="button"
            role="tab"
            aria-selected={tab === t}
            aria-controls="profile-tabpanel"
            tabIndex={tab === t ? 0 : -1}
            className={tab === t ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => select(t)}
            onKeyDown={onKeyDown}
          >
            {LABELS[t]}
          </button>
        ))}
      </div>
      <div id="profile-tabpanel" role="tabpanel" aria-labelledby={`profile-tab-${tab}`}>
        {tab === 'about' && <ProfileDetails profile={profile} isOwner={isOwner} />}
        {tab === 'posts' && (
          <ProfilePostList source="author" authorId={profile.userId} authorName={profile.fullName} isOwner={isOwner} />
        )}
        {tab === 'saved' && <ProfilePostList source="saved" />}
      </div>
    </>
  );
}
