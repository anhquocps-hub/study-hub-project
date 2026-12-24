import { useState, type ReactNode } from 'react';
import { fileUrl, getErrorMessage } from '../../../services/http-client';
import { Avatar, ConfirmDialog, DialogFrame, DialogFrameTitle, IconX, Skeleton, toast } from '../../../shared/ui';
import { schoolVerificationApi, VerifiedBadge } from '../../school-verification';
import { adminUsersApi } from '../api';
import { useAdminUserDetail } from '../hooks/useAdminUserDetail';
import type { AdminUserDetail, ProfileImageKind } from '../model/admin-user-schemas';
import { EMPTY_CELL } from '../model/format';
import { UserStatusBadge } from './UserStatusBadge';
import styles from './UserDrawer.module.css';

const NO_DATA = 'Chưa có dữ liệu';

function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className={styles.section}>
      <header className={styles.sectionHeader}>
        <h3 className={styles.sectionTitle}>{title}</h3>
        {aside && <span className={styles.sectionAside}>{aside}</span>}
      </header>
      {children}
    </section>
  );
}

function Empty() {
  return <p className={styles.empty}>{NO_DATA}</p>;
}

const TAG_TONE: Record<string, string> = { 'Đang tuyển': styles.tagGreen, 'Đang hoạt động': styles.tagGreen, Guild: styles.tagAccent };

/** F14: trạng thái xác minh trường, admin thu hồi được (ví dụ khi có báo cáo gian lận). */
function SchoolVerificationRow({ user, onChanged }: { user: AdminUserDetail; onChanged: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const verification = user.schoolVerification ?? null;

  const revoke = async () => {
    setBusy(true);
    setError(null);
    try {
      await schoolVerificationApi.revokeUserVerification(user.id);
      toast.success(`Đã thu hồi xác minh trường của ${user.fullName}.`);
      setConfirming(false);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.verifyRow}>
      <div>
        <p className={styles.verifyLabel}>Xác minh trường</p>
        {verification ? (
          <p className={styles.verifyValue}>
            <VerifiedBadge university={user.university?.name} /> {verification.email} ·{' '}
            {new Date(verification.verifiedAt).toLocaleDateString('vi-VN')}
          </p>
        ) : (
          <p className={styles.verifyValue}>Chưa xác minh</p>
        )}
      </div>
      {verification && (
        <button type="button" className={styles.action} onClick={() => setConfirming(true)}>
          Thu hồi xác minh
        </button>
      )}
      {confirming && (
        <ConfirmDialog
          title="Thu hồi xác minh trường?"
          message={`${user.fullName} sẽ mất huy hiệu và không tham gia thêm được cộng đồng nội bộ của trường cho tới khi xác minh lại. Email trường được giải phóng.`}
          confirmLabel="Thu hồi xác minh"
          isBusy={busy}
          error={error}
          onConfirm={() => void revoke()}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  );
}

const IMAGE_LABEL: Record<ProfileImageKind, string> = { avatar: 'Ảnh đại diện', cover: 'Ảnh bìa' };

/** BR-F12-20: admin gỡ ảnh hồ sơ vi phạm; người dùng quay về ảnh mặc định. */
function ProfileImagesRow({ user, onChanged }: { user: AdminUserDetail; onChanged: () => void }) {
  const [confirming, setConfirming] = useState<ProfileImageKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urls: Record<ProfileImageKind, string | null> = { avatar: user.avatarUrl, cover: user.coverUrl };

  const remove = async (kind: ProfileImageKind) => {
    setBusy(true);
    setError(null);
    try {
      await adminUsersApi.removeProfileImage(user.id, kind);
      toast.success(`Đã gỡ ${IMAGE_LABEL[kind].toLowerCase()} của ${user.fullName}.`);
      setConfirming(null);
      onChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ul className={styles.mediaList}>
      {(['avatar', 'cover'] as const).map((kind) => {
        const url = urls[kind];
        return (
          <li key={kind} className={styles.mediaRow}>
            {url ? (
              <img src={fileUrl(url)} alt="" className={kind === 'avatar' ? styles.mediaAvatar : styles.mediaCover} />
            ) : (
              <span className={kind === 'avatar' ? styles.mediaAvatar : styles.mediaCover} aria-hidden="true" />
            )}
            <div className={styles.mediaText}>
              <p className={styles.verifyLabel}>{IMAGE_LABEL[kind]}</p>
              <p className={styles.verifyValue}>{url ? 'Đang dùng ảnh tải lên' : 'Ảnh mặc định'}</p>
            </div>
            {url && (
              <button
                type="button"
                className={styles.action}
                onClick={() => setConfirming(kind)}
                aria-label={`Gỡ ${IMAGE_LABEL[kind].toLowerCase()} của ${user.fullName}`}
              >
                Gỡ ảnh
              </button>
            )}
          </li>
        );
      })}
      {confirming && (
        <ConfirmDialog
          title={`Gỡ ${IMAGE_LABEL[confirming].toLowerCase()}?`}
          message={`Ảnh bị xóa hẳn và ${user.fullName} quay về ${confirming === 'avatar' ? 'ảnh chữ cái đầu tên' : 'ảnh bìa mặc định'}. Họ vẫn tải ảnh khác lên được.`}
          confirmLabel="Gỡ ảnh"
          isBusy={busy}
          error={error}
          onConfirm={() => void remove(confirming)}
          onCancel={() => {
            setConfirming(null);
            setError(null);
          }}
        />
      )}
    </ul>
  );
}

function DetailBody({ user, onChanged }: { user: AdminUserDetail; onChanged: () => void }) {
  const subline = [user.studentId ? `MSSV: ${user.studentId}` : user.title, user.cohort].filter(Boolean).join(' • ');
  return (
    <>
      <section className={styles.summary}>
        <div className={styles.summaryTop}>
          <Avatar name={user.fullName} src={user.avatarUrl} className={styles.avatar} />
          <div className={styles.summaryText}>
            <div className={styles.nameRow}>
              <h2 className={styles.name}>{user.fullName}</h2>
              <UserStatusBadge user={user} />
            </div>
            <p className={styles.subline}>{subline || EMPTY_CELL}</p>
            <p className={styles.email}>{user.email}</p>
          </div>
        </div>
        {user.stats ? (
          <dl className={styles.stats}>
            <div>
              <dt>Space Tham gia</dt>
              <dd>{user.stats.spaces} Nhóm</dd>
            </div>
            <div>
              <dt>Bài đã đăng</dt>
              <dd className={styles.accent}>{user.stats.posts} Post</dd>
            </div>
            <div>
              <dt>Báo cáo vi phạm</dt>
              <dd className={user.stats.reports > 0 ? styles.danger : styles.success}>{user.stats.reports} Báo cáo</dd>
            </div>
          </dl>
        ) : (
          <Empty />
        )}
      </section>

      <Section title="Ảnh hồ sơ">
        <ProfileImagesRow user={user} onChanged={onChanged} />
      </Section>

      <Section title="Thông tin trường & thẻ sinh viên">
        <dl className={styles.grid}>
          {(user.verification ?? [{ label: 'Trường đào tạo', value: user.university?.name ?? EMPTY_CELL }]).map((item) => (
            <div key={item.label}>
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
        <SchoolVerificationRow user={user} onChanged={onChanged} />
      </Section>

      <Section
        title="Không gian đang hoạt động"
        aside={user.stats ? `${user.stats.spaces} nhóm` : undefined}
      >
        {user.spaces ? (
          <ul className={styles.list}>
            {user.spaces.map((space) => (
              <li key={space.id} className={styles.space}>
                <span className={styles.spaceIcon} aria-hidden="true">
                  #
                </span>
                <span className={styles.spaceText}>
                  <span className={styles.spaceName}>{space.name}</span>
                  <span className={styles.meta}>
                    Vai trò: {space.role} • {space.members} thành viên
                  </span>
                </span>
                <span className={`${styles.tag} ${TAG_TONE[space.tag] ?? ''}`}>{space.tag}</span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </Section>

      <Section title="Bài đăng & hoạt động gần nhất" aside={user.recentPosts ? `${user.recentPosts.length} bài gần nhất` : undefined}>
        {user.recentPosts ? (
          <ul className={styles.list}>
            {user.recentPosts.map((post) => (
              <li key={post.id} className={styles.post}>
                <p className={styles.postHead}>
                  <span className={styles.postTitle}>{post.title}</span>
                  <span className={styles.meta}>{post.at}</span>
                </p>
                <p className={styles.postExcerpt}>{post.excerpt}</p>
                <p className={styles.postFoot}>
                  <span>❤️ {post.likes} quan tâm</span>
                  <span>💬 {post.comments} bình luận</span>
                  <span className={post.status === 'Đã gỡ' ? styles.danger : styles.success}>Trạng thái: {post.status}</span>
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <Empty />
        )}
      </Section>
    </>
  );
}

interface UserDrawerProps {
  userId: string;
  onClose: () => void;
}

/**
 * Ngăn chi tiết trượt từ phải (Figma "Detailed User Drawer", rộng 576px).
 * Dùng DialogFrame (Radix): nền phía sau bị khóa và focus giữ trong ngăn.
 * Đóng bằng nút X, "Đóng ngăn", phím Esc hoặc bấm vùng nền mờ. Đóng thì trả focus về nút đã mở.
 */
export function UserDrawer({ userId, onClose }: UserDrawerProps) {
  const { state, retry } = useAdminUserDetail(userId);

  return (
    <DialogFrame placement="right" className={styles.panel} onClose={onClose}>
      <div className={styles.inner}>
        <header className={styles.header}>
          <DialogFrameTitle asChild>
            <h2 className={styles.headerTitle}>Chi tiết người dùng</h2>
          </DialogFrameTitle>
          <button type="button" className={styles.close} aria-label="Đóng" onClick={onClose}>
            <IconX size={16} />
          </button>
        </header>

        <div className={styles.body}>
          {state.status === 'loading' && (
            <div className={styles.loading} role="status" aria-label="Đang tải hồ sơ">
              <Skeleton height="168px" />
              <Skeleton height="137px" />
              <Skeleton height="200px" />
            </div>
          )}
          {state.status === 'error' && (
            <div className={styles.error} role="alert">
              <p>{state.message}</p>
              {state.httpStatus !== 404 && (
                <button type="button" className={styles.action} onClick={retry}>
                  Thử lại
                </button>
              )}
            </div>
          )}
          {state.status === 'success' && <DetailBody user={state.data} onChanged={retry} />}
        </div>

        <footer className={styles.footer}>
          <button type="button" className={styles.footerClose} onClick={onClose}>
            Đóng ngăn
          </button>
        </footer>
      </div>
    </DialogFrame>
  );
}
