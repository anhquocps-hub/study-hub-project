import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, GENERIC_ERROR } from '../../../services/http-client';
import { Button, ConfirmDialog, Modal, SelectField, TextArea, TextField, toast } from '../../../shared/ui';
import { communitiesApi } from '../api';
import { notifyMembershipChanged } from '../hooks/useCommunities';
import { VISIBILITY_LABELS, type Community, type CommunitySettingsInput, type Visibility } from '../model/community-schemas';
import formStyles from './CreateCommunityDialog.module.css';
import styles from './CommunityManage.module.css';

const VISIBILITY_HINTS: Record<Visibility, string> = {
  PUBLIC: 'Ai cũng xem và tham gia được.',
  SCHOOL_ONLY: 'Chỉ sinh viên cùng trường xem và tham gia được.',
  PRIVATE: 'Người khác phải gửi yêu cầu, bạn hoặc điều hành viên duyệt mới vào được.',
};

interface Props {
  community: Community;
  onSaved: (community: Community) => void;
  onClose: () => void;
}

/** Chủ cộng đồng sửa tên, mô tả, ai được xem; hoặc lưu trữ cộng đồng (PATCH / DELETE /communities/:id). */
export function CommunitySettingsDialog({ community, onSaved, onClose }: Props) {
  const navigate = useNavigate();
  const [values, setValues] = useState<CommunitySettingsInput>({
    name: community.name,
    description: community.description,
    visibility: community.visibility,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [archiving, setArchiving] = useState(false);

  const set = <K extends keyof CommunitySettingsInput>(key: K, value: CommunitySettingsInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
  };

  // Cộng đồng không gắn trường thì không chọn được "Nội bộ trường"
  const visibilities = (['PUBLIC', 'SCHOOL_ONLY', 'PRIVATE'] as const).filter((v) => v !== 'SCHOOL_ONLY' || community.university);
  const openingUp = community.visibility === 'PRIVATE' && values.visibility !== 'PRIVATE' && community.pendingCount > 0;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = values.name.trim();
    if (name.length < 3 || name.length > 80) {
      setErrors({ name: name.length < 3 ? 'Tên cộng đồng cần ít nhất 3 ký tự.' : 'Tên cộng đồng tối đa 80 ký tự.' });
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const saved = await communitiesApi.updateCommunity(community.id, values);
      notifyMembershipChanged();
      toast.success('Đã lưu cài đặt cộng đồng.');
      onSaved(saved);
      onClose();
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors);
        setFormError(Object.keys(err.fieldErrors).length ? null : err.status === 409 ? 'Đã có cộng đồng cùng tên.' : err.message);
      } else setFormError(GENERIC_ERROR);
    }
  };

  const archive = async () => {
    setArchiving(true);
    setArchiveError(null);
    try {
      await communitiesApi.archiveCommunity(community.id);
      notifyMembershipChanged();
      toast.success(`Đã lưu trữ “${community.name}”.`);
      void navigate('/communities', { replace: true });
    } catch (err) {
      setArchiving(false);
      setArchiveError(err instanceof ApiError ? err.message : GENERIC_ERROR);
    }
  };

  if (confirmArchive)
    return (
      <ConfirmDialog
        title="Lưu trữ cộng đồng?"
        message={`“${community.name}” sẽ ẩn khỏi danh sách, thành viên không vào được nữa. Bài viết và tin nhắn vẫn được giữ lại.`}
        confirmLabel="Lưu trữ"
        isBusy={archiving}
        error={archiveError}
        onConfirm={() => void archive()}
        onCancel={() => setConfirmArchive(false)}
      />
    );

  return (
    <Modal title="Cài đặt cộng đồng" onClose={onClose} isBusy={busy}>
      <form className={formStyles.form} onSubmit={(event) => void submit(event)} noValidate>
        <TextField
          label="Tên cộng đồng"
          value={values.name}
          onChange={(event) => set('name', event.target.value)}
          maxLength={80}
          required
          error={errors.name || undefined}
        />
        <SelectField
          label="Ai được xem và tham gia"
          value={values.visibility}
          onChange={(event) => set('visibility', event.target.value as Visibility)}
          options={visibilities.map((v) => ({ value: v, label: VISIBILITY_LABELS[v] }))}
          hint={
            openingUp
              ? `${VISIBILITY_HINTS[values.visibility]} ${community.pendingCount} yêu cầu đang chờ vẫn cần bạn duyệt.`
              : VISIBILITY_HINTS[values.visibility]
          }
          error={errors.visibility || undefined}
        />
        <TextArea
          label="Mô tả"
          labelAside="Không bắt buộc"
          value={values.description}
          onChange={(event) => set('description', event.target.value)}
          maxLength={1000}
          rows={3}
          error={errors.description || undefined}
        />
        {formError && (
          <p className={formStyles.error} role="alert">
            {formError}
          </p>
        )}
        <div className={formStyles.actions}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" isLoading={busy} loadingText="Đang lưu…">
            Lưu thay đổi
          </Button>
        </div>
      </form>

      <section className={styles.danger} aria-labelledby="community-danger-title">
        <div>
          <h3 id="community-danger-title" className={styles.dangerTitle}>
            Lưu trữ cộng đồng
          </h3>
          <p className={styles.dangerText}>Ẩn cộng đồng khỏi mọi danh sách. Dữ liệu vẫn được giữ lại.</p>
        </div>
        <Button type="button" variant="danger" onClick={() => setConfirmArchive(true)} disabled={busy}>
          Lưu trữ…
        </Button>
      </section>
    </Modal>
  );
}
