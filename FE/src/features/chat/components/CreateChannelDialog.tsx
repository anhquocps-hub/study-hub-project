import { useState, type FormEvent } from 'react';
import { ApiError, GENERIC_ERROR } from '../../../services/http-client';
import { Button, IconHash, Modal, TextField } from '../../../shared/ui';
import { spaceApi } from '../api';
import type { ChatRoom } from '../model/chat-schemas';
import { channelNameSchema, type SpaceChannel } from '../model/space-schemas';
import styles from './CreateChannelDialog.module.css';

interface CreateChannelDialogProps {
  room: Pick<ChatRoom, 'id' | 'kind' | 'name'>;
  onCreated: (channel: SpaceChannel) => void;
  onClose: () => void;
}

/** Trưởng nhóm / điều hành viên thêm kênh chat cho Không gian nhóm hoặc Cộng đồng. */
export function CreateChannelDialog({ room, onCreated, onClose }: CreateChannelDialogProps) {
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = channelNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setBusy(true);
    setError(null);
    try {
      const channel =
        room.kind === 'SPACE'
          ? await spaceApi.createChannel(room.id, parsed.data)
          : await spaceApi.createCommunityChannel(room.id, parsed.data);
      onCreated(channel);
    } catch (err) {
      setError(err instanceof ApiError ? (err.fieldErrors?.name ?? err.message) : GENERIC_ERROR);
      setBusy(false);
    }
  };

  return (
    <Modal title="Tạo kênh mới" onClose={onClose} isBusy={busy} size="sm">
      <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
        <p className={styles.lead}>Kênh mới sẽ hiện cho mọi thành viên của {room.name}.</p>
        <TextField
          label="Tên kênh"
          value={name}
          onChange={(event) => {
            // Gõ tới đâu chuẩn hóa tới đó: chữ thường, khoảng trắng thành gạch ngang
            setName(event.target.value.toLowerCase().replace(/\s+/g, '-'));
            setError(null);
          }}
          placeholder="vd: tai-lieu, hoi-dap"
          maxLength={32}
          autoFocus
          leadingIcon={<IconHash size={16} />}
          hint="2–32 ký tự: chữ thường không dấu, số, dấu gạch ngang."
          error={error ?? undefined}
        />
        <div className={styles.actions}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" isLoading={busy} loadingText="Đang tạo…">
            Tạo kênh
          </Button>
        </div>
      </form>
    </Modal>
  );
}
