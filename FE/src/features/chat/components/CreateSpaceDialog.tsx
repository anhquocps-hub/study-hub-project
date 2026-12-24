import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, GENERIC_ERROR } from '../../../services/http-client';
import { notifyRoomsChanged } from '../../../shared/lib/rooms-events';
import { Button, Modal, TextArea, TextField, toast } from '../../../shared/ui';
import { spaceApi } from '../api';
import { SPACE_DESCRIPTION_MAX, spaceNameSchema } from '../model/space-schemas';
import styles from './CreateSpaceDialog.module.css';

/** Tự tạo không gian nhóm (không cần bài tuyển): người tạo là trưởng nhóm, có sẵn kênh #general. */
export function CreateSpaceDialog({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [errors, setErrors] = useState<{ name?: string; description?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = spaceNameSchema.safeParse(name);
    if (!parsed.success) return setErrors({ name: parsed.error.issues[0].message });
    setBusy(true);
    setErrors({});
    try {
      const room = await spaceApi.createSpace({ name: parsed.data, description: description.trim() });
      notifyRoomsChanged();
      toast.success(`Đã tạo ${room.name}. Mời bạn bè vào nhóm từ nút bánh răng.`);
      onClose();
      navigate(`/spaces/${room.id}`);
    } catch (err) {
      const fields = err instanceof ApiError ? err.fieldErrors : undefined;
      setErrors({
        name: fields?.name,
        description: fields?.description,
        form: fields?.name || fields?.description ? undefined : err instanceof ApiError ? err.message : GENERIC_ERROR,
      });
      setBusy(false);
    }
  };

  return (
    <Modal title="Tạo không gian nhóm" onClose={onClose} isBusy={busy} size="sm">
      <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
        <p className={styles.lead}>
          Nhóm riêng để học, làm đồ án hay ôn thi cùng bạn bè. Chỉ người được mời mới thấy nhóm.
        </p>
        <TextField
          label="Tên nhóm"
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setErrors((current) => ({ ...current, name: undefined }));
          }}
          placeholder="vd: Ôn thi CTDL nhóm 3"
          maxLength={80}
          autoFocus
          required
          error={errors.name}
        />
        <TextArea
          label="Mô tả (không bắt buộc)"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Nhóm làm gì, họp khi nào…"
          maxLength={SPACE_DESCRIPTION_MAX}
          rows={3}
          error={errors.description}
        />
        {errors.form && (
          <p className={styles.error} role="alert">
            {errors.form}
          </p>
        )}
        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" isLoading={busy} loadingText="Đang tạo…">
            Tạo nhóm
          </Button>
        </div>
      </form>
    </Modal>
  );
}
