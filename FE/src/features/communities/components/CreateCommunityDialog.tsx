import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, GENERIC_ERROR } from '../../../services/http-client';
import { Button, Modal, SelectField, TextArea, TextField, toast } from '../../../shared/ui';
import { useProfile } from '../../profiles';
import { schoolVerificationPath } from '../../school-verification';
import { communitiesApi } from '../api';
import { notifyMembershipChanged } from '../hooks/useCommunities';
import {
  TYPE_LABELS,
  VISIBILITY_LABELS,
  type CommunityType,
  type CreateCommunityInput,
  type Visibility,
} from '../model/community-schemas';
import styles from './CreateCommunityDialog.module.css';

/** Cộng đồng chung của trường (UNIVERSITY) do quản trị viên tạo, nên sinh viên chỉ chọn được hai loại này (BR-F14-06). */
const CREATABLE_TYPES = ['INTEREST', 'SUBJECT'] as const satisfies readonly CommunityType[];

const TYPE_HINTS: Record<(typeof CREATABLE_TYPES)[number], string> = {
  INTEREST: 'Nhóm theo sở thích, không cần gắn với trường.',
  SUBJECT: 'Cộng đồng cho một môn học của trường bạn. Cần quản trị viên duyệt trước khi hiện.',
};

const VISIBILITY_HINTS: Record<Visibility, string> = {
  PUBLIC: 'Ai cũng xem và tham gia được.',
  SCHOOL_ONLY: 'Chỉ sinh viên đã xác minh cùng trường xem và tham gia được. Cần quản trị viên duyệt trước khi hiện.',
  PRIVATE: 'Người khác phải gửi yêu cầu, bạn duyệt mới vào được.',
};

/** Sinh viên tạo cộng đồng; người tạo thành chủ cộng đồng (POST /communities). */
export function CreateCommunityDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const { state: profile } = useProfile('me');
  const me = profile.status === 'success' ? profile.data : null;
  const myUniversity = me?.university?.id ?? '';
  const [values, setValues] = useState<CreateCommunityInput>({
    name: '',
    type: 'INTEREST',
    visibility: 'PUBLIC',
    universityId: '',
    subjectCode: '',
    description: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Cộng đồng gắn trường luôn là trường của mình (BR-F14-06): môn học, hoặc chỉ cho sinh viên cùng trường.
  const tiedToSchool = values.type === 'SUBJECT' || values.visibility === 'SCHOOL_ONLY';
  const universityId = tiedToSchool ? myUniversity : '';
  const needsVerification = tiedToSchool && !!me && (!myUniversity || !me.schoolVerified);
  const set = <K extends keyof CreateCommunityInput>(key: K, value: CreateCommunityInput[K]) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: '' }));
  };

  const validate = () => {
    const next: Record<string, string> = {};
    const name = values.name.trim();
    if (name.length < 3) next.name = 'Tên cộng đồng cần ít nhất 3 ký tự.';
    else if (name.length > 80) next.name = 'Tên cộng đồng tối đa 80 ký tự.';
    if (values.type === 'SUBJECT' && !values.subjectCode.trim()) next.subjectCode = 'Nhập mã môn, ví dụ IT204.';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validate() || needsVerification) return;
    setBusy(true);
    setFormError(null);
    try {
      const created = await communitiesApi.createCommunity({ ...values, universityId });
      notifyMembershipChanged();
      if (created.status === 'PENDING_APPROVAL') {
        toast.success('Đã gửi yêu cầu tạo cộng đồng. Cộng đồng sẽ hiện sau khi quản trị viên duyệt.');
        onClose();
        return;
      }
      toast.success(`Đã tạo cộng đồng “${created.name}”.`);
      onClose();
      void navigate(`/communities/${created.id}`);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors);
        setFormError(Object.keys(err.fieldErrors).length ? null : err.status === 409 ? 'Đã có cộng đồng cùng tên.' : err.message);
      } else setFormError(GENERIC_ERROR);
    }
  };


  return (
    <Modal title="Tạo cộng đồng" onClose={onClose} isBusy={busy}>
      <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
        <TextField
          label="Tên cộng đồng"
          value={values.name}
          onChange={(event) => set('name', event.target.value)}
          placeholder="vd: Lập trình Web nâng cao – HCMUTE"
          maxLength={80}
          required
          autoFocus
          error={errors.name || undefined}
        />

        <fieldset className={styles.types}>
          <legend className={styles.legend}>Loại cộng đồng</legend>
          {CREATABLE_TYPES.map((type) => (
            <label key={type} className={values.type === type ? `${styles.type} ${styles.typeActive}` : styles.type}>
              <input
                type="radio"
                name="type"
                value={type}
                checked={values.type === type}
                onChange={() => set('type', type)}
                className={styles.radio}
              />
              <span className={styles.typeName}>{TYPE_LABELS[type]}</span>
              <span className={styles.typeHint}>{TYPE_HINTS[type]}</span>
            </label>
          ))}
          <p className={styles.typeNote}>Cộng đồng chung của cả trường do quản trị viên UniSpace tạo.</p>
        </fieldset>

        {values.type === 'SUBJECT' && (
          <TextField
            label="Mã môn"
            value={values.subjectCode}
            onChange={(event) => set('subjectCode', event.target.value)}
            placeholder="vd: IT204"
            maxLength={20}
            required
            error={errors.subjectCode || undefined}
          />
        )}

        <SelectField
          label="Ai được xem và tham gia"
          value={values.visibility}
          onChange={(event) => set('visibility', event.target.value as Visibility)}
          options={(['PUBLIC', 'SCHOOL_ONLY', 'PRIVATE'] as const).map((v) => ({ value: v, label: VISIBILITY_LABELS[v] }))}
          hint={VISIBILITY_HINTS[values.visibility]}
          error={errors.visibility || undefined}
        />

        {tiedToSchool && me && (
          <div className={needsVerification ? styles.schoolWarn : styles.schoolNote} role={needsVerification ? 'alert' : undefined}>
            {!myUniversity ? (
              <>
                Cộng đồng này gắn với trường của bạn, nhưng hồ sơ chưa có trường.{' '}
                <Link to="/profile/edit" onClick={onClose}>
                  Cập nhật hồ sơ
                </Link>
              </>
            ) : needsVerification ? (
              <>
                Cộng đồng gắn với {me.university?.name}. Bạn cần xác minh là sinh viên của trường trước khi tạo.{' '}
                <Link to={schoolVerificationPath()} onClick={onClose}>
                  Xác minh trường
                </Link>
              </>
            ) : (
              <>Cộng đồng gắn với {me.university?.name}, sẽ hiện sau khi quản trị viên duyệt.</>
            )}
          </div>
        )}

        <TextArea
          label="Mô tả"
          labelAside="Không bắt buộc"
          value={values.description}
          onChange={(event) => set('description', event.target.value)}
          placeholder="Cộng đồng dành cho ai, thường thảo luận gì…"
          maxLength={1000}
          rows={3}
          error={errors.description || undefined}
        />

        {formError && (
          <p className={styles.error} role="alert">
            {formError}
          </p>
        )}
        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" isLoading={busy} loadingText="Đang tạo…" disabled={needsVerification}>
            Tạo cộng đồng
          </Button>
        </div>
      </form>
    </Modal>
  );
}
