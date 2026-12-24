import { useState } from 'react';
import { getErrorMessage } from '../../../services/http-client';
import { Button, Modal, toast } from '../../../shared/ui';
import { useNotificationSettings } from '../hooks/useGroupRealtime';
import { isMuted, type GroupKind, type MuteFor, type NotifyLevel } from '../model/chat-schemas';
import styles from './NotificationSettingsDialog.module.css';

const LEVELS: { value: NotifyLevel; label: string; hint: string }[] = [
  { value: 'ALL', label: 'Tất cả tin nhắn', hint: 'Báo mỗi khi có tin mới trong nhóm.' },
  { value: 'MENTIONS', label: 'Chỉ khi được nhắc @', hint: 'Chỉ báo khi có người nhắc tên bạn.' },
  { value: 'NONE', label: 'Không có gì', hint: 'Không báo. Vẫn thấy tin khi mở nhóm.' },
];

const MUTE_OPTIONS: { value: Exclude<MuteFor, null>; label: string }[] = [
  { value: 15, label: '15 phút' },
  { value: 60, label: '1 giờ' },
  { value: 480, label: '8 giờ' },
  { value: 1440, label: '24 giờ' },
  { value: 'forever', label: 'Đến khi tôi bật lại' },
];

/** "đến 14:30" / "đến 14:30 25/12"; tắt tiếng vô thời hạn thì "đến khi bạn bật lại". */
export function mutedUntilText(mutedUntil: string) {
  const at = new Date(mutedUntil);
  if (at.getFullYear() >= 9999) return 'đến khi bạn bật lại';
  const sameDay = at.toDateString() === new Date().toDateString();
  const time = at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  return sameDay ? `đến ${time}` : `đến ${time} ${at.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`;
}

interface NotificationSettingsDialogProps {
  kind: GroupKind;
  groupId: string;
  groupName: string;
  userId: string;
  onClose: () => void;
}

/** Cài đặt thông báo tin nhắn của một nhóm: mức báo và tắt tiếng tạm thời. Thông báo chỉ hiện trong app. */
export function NotificationSettingsDialog({ kind, groupId, groupName, userId, onClose }: NotificationSettingsDialogProps) {
  const { get, update } = useNotificationSettings(userId);
  const current = get(kind, groupId);
  const [level, setLevel] = useState<NotifyLevel>(current.level);
  const [busy, setBusy] = useState<'save' | 'mute' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const muted = isMuted(current);

  const run = async (kindOfAction: 'save' | 'mute', input: { level?: NotifyLevel; muteFor?: MuteFor }, done: string) => {
    setBusy(kindOfAction);
    setError(null);
    try {
      await update(kind, groupId, input);
      toast.success(done);
      if (kindOfAction === 'save') onClose();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Modal title={`Thông báo của ${groupName}`} onClose={onClose} isBusy={busy !== null} size="sm">
      <div className={styles.body}>
        <fieldset className={styles.fieldset}>
          <legend className={styles.legend}>Báo cho tôi khi</legend>
          {LEVELS.map((option) => (
            <label key={option.value} className={styles.option}>
              <input
                type="radio"
                name="notify-level"
                value={option.value}
                checked={level === option.value}
                onChange={() => setLevel(option.value)}
                className={styles.radio}
              />
              <span className={styles.optionText}>
                <span className={styles.optionLabel}>{option.label}</span>
                <span className={styles.optionHint}>{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <section className={styles.mute} aria-labelledby="mute-title">
          <h3 id="mute-title" className={styles.legend}>
            Tắt tiếng tạm thời
          </h3>
          {muted ? (
            <div className={styles.mutedRow}>
              <p className={styles.mutedText} role="status">
                Đang tắt tiếng {mutedUntilText(current.mutedUntil!)}. Không báo kể cả khi được nhắc tên.
              </p>
              <Button
                variant="secondary"
                isLoading={busy === 'mute'}
                onClick={() => void run('mute', { muteFor: null }, 'Đã bật lại thông báo.')}
              >
                Bật lại
              </Button>
            </div>
          ) : (
            <div className={styles.muteOptions}>
              {MUTE_OPTIONS.map((option) => (
                <Button
                  key={String(option.value)}
                  variant="secondary"
                  className={styles.muteBtn}
                  disabled={busy !== null}
                  onClick={() => void run('mute', { muteFor: option.value }, `Đã tắt tiếng ${groupName}.`)}
                >
                  {option.label}
                </Button>
              ))}
            </div>
          )}
        </section>

        <p className={styles.note}>Thông báo hiện ngay trong UniSpace khi bạn đang mở ứng dụng.</p>

        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <div className={styles.actions}>
          <Button variant="secondary" onClick={onClose} disabled={busy !== null}>
            Hủy
          </Button>
          <Button
            isLoading={busy === 'save'}
            disabled={busy !== null || level === current.level}
            onClick={() => void run('save', { level }, 'Đã lưu cài đặt thông báo.')}
          >
            Lưu
          </Button>
        </div>
      </div>
    </Modal>
  );
}
