import { useId, useState } from 'react';
import { ApiError, getErrorMessage } from '../../../services/http-client';
import { Button, Modal } from '../../../shared/ui';
import { reportsApi } from '../api';
import {
  REASON_LABELS,
  REPORT_DESCRIPTION_MAX,
  REPORT_REASONS,
  TARGET_NOUNS,
  type ReportReason,
  type ReportTargetType,
} from '../model/report-schemas';
import styles from './Report.module.css';

export interface ReportTarget {
  type: ReportTargetType;
  id: string;
  /** Phần nối sau tên loại đối tượng, ví dụ "của Minh Tuấn" hay tên nhóm. */
  name?: string;
}

interface ReportDialogProps {
  target: ReportTarget;
  onClose: () => void;
}

/** "Báo cáo bài viết của Minh Tuấn", "Báo cáo nhóm Đồ án Web". */
export function reportTitle(target: ReportTarget) {
  const noun = TARGET_NOUNS[target.type];
  return target.name ? `Báo cáo ${noun} ${target.name}` : `Báo cáo ${noun}`;
}

export const REPORT_SUCCESS = 'Đã gửi báo cáo. Cảm ơn bạn đã giúp cộng đồng an toàn hơn.';

/** Hộp thoại báo cáo vi phạm (US-F12-01, BR-F12-02..04). */
export function ReportDialog({ target, onClose }: ReportDialogProps) {
  const ids = useId();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState(false);

  const needsDescription = reason === 'OTHER';
  const canSend = reason !== null && (!needsDescription || description.trim().length > 0);

  const send = async () => {
    if (!reason) return;
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      await reportsApi.createReport({ targetType: target.type, targetId: target.id, reason, description: description.trim() });
      setSent(true);
    } catch (err) {
      setError(getErrorMessage(err));
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors);
    } finally {
      setBusy(false);
    }
  };

  const title = reportTitle(target);

  return (
    <Modal title={title} onClose={onClose} isBusy={busy} size="sm">
      {sent ? (
        <div className={styles.form}>
          <p className={styles.success} role="status">
            {REPORT_SUCCESS}
          </p>
          <div className={styles.actions}>
            <Button onClick={onClose}>Xong</Button>
          </div>
        </div>
      ) : (
        <form
          className={styles.form}
          onSubmit={(event) => {
            event.preventDefault();
            if (canSend) void send();
          }}
        >
          <fieldset className={styles.reasons}>
            <legend className={styles.label}>Lý do</legend>
            {REPORT_REASONS.map((value) => (
              <label key={value} className={styles.reason}>
                <input
                  type="radio"
                  name={`${ids}-reason`}
                  value={value}
                  checked={reason === value}
                  onChange={() => setReason(value)}
                  disabled={busy}
                />
                {REASON_LABELS[value]}
              </label>
            ))}
          </fieldset>
          <label className={styles.field}>
            <span className={styles.label}>
              Mô tả {needsDescription ? <span className={styles.muted}>(bắt buộc)</span> : <span className={styles.muted}>(tùy chọn)</span>}
            </span>
            <textarea
              className={styles.textarea}
              value={description}
              maxLength={REPORT_DESCRIPTION_MAX}
              rows={3}
              required={needsDescription}
              aria-invalid={fieldErrors.description ? true : undefined}
              placeholder="Mô tả ngắn để admin xử lý nhanh hơn"
              onChange={(event) => setDescription(event.target.value)}
              disabled={busy}
            />
            <span className={styles.counter}>
              {description.length}/{REPORT_DESCRIPTION_MAX}
            </span>
            {fieldErrors.description && <span className={styles.fieldError}>{fieldErrors.description}</span>}
          </label>
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.actions}>
            <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
              Hủy
            </Button>
            <Button type="submit" variant="danger" isLoading={busy} disabled={!canSend}>
              Gửi báo cáo
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
