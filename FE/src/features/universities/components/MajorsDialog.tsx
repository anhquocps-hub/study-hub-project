import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, getErrorMessage } from '../../../services/http-client';
import { Button, ConfirmDialog, ErrorState, Modal, Skeleton, TextField, toast } from '../../../shared/ui';
import { universitiesApi } from '../api';
import type { AdminMajor, AdminUniversity } from '../model/university-schemas';
import styles from './UniversityManager.module.css';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; items: AdminMajor[] };

const fieldMessage = (error: unknown) =>
  error instanceof ApiError ? (Object.values(error.fieldErrors)[0] ?? error.message) : getErrorMessage(error);

const keepOld = (count: number) => (count > 0 ? `${count} sinh viên hiện tại vẫn giữ ngành cũ.` : 'Chưa có sinh viên nào học ngành này.');

/** F14b — danh sách ngành của một trường: thêm, đổi tên, xóa (BR-F14b-16 → 18). */
export function MajorsDialog({
  university,
  onClose,
  onChanged,
}: {
  university: AdminUniversity;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [name, setName] = useState('');
  const [addError, setAddError] = useState<string>();
  const [renaming, setRenaming] = useState<AdminMajor | null>(null);
  const [removing, setRemoving] = useState<AdminMajor | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fetchList = useCallback(
    (signal?: AbortSignal) =>
      universitiesApi
        .listMajors(university.id, signal)
        .then((items) => {
          if (!signal?.aborted) setLoad({ status: 'ready', items });
        })
        .catch((error: unknown) => {
          if (!signal?.aborted) setLoad({ status: 'error', message: getErrorMessage(error) });
        }),
    [university.id],
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchList(controller.signal);
    return () => controller.abort();
  }, [fetchList]);

  /** Trả về câu lỗi để từng form tự hiện; null là đã xong. */
  const run = async (action: () => Promise<unknown>, done: string): Promise<string | null> => {
    setBusy(true);
    try {
      await action();
      await fetchList();
      onChanged();
      toast.success(done);
      return null;
    } catch (error) {
      return fieldMessage(error);
    } finally {
      setBusy(false);
    }
  };

  const add = async (event: FormEvent) => {
    event.preventDefault();
    const value = name.trim();
    if (value.length < 2) return setAddError('Tên ngành cần ít nhất 2 ký tự.');
    const error = await run(() => universitiesApi.addMajor(university.id, value), `Đã thêm ngành ${value}.`);
    setAddError(error ?? undefined);
    if (!error) setName('');
  };

  const remove = async () => {
    if (!removing) return;
    const error = await run(() => universitiesApi.removeMajor(removing.id), `Đã xóa ngành ${removing.name}.`);
    setRemoveError(error);
    if (!error) setRemoving(null);
  };

  const items = load.status === 'ready' ? load.items : [];

  return (
    <Modal title={`Ngành · ${university.name}`} onClose={onClose} isBusy={busy}>
      <div className={styles.form}>
        <form className={styles.addMajor} onSubmit={(e) => void add(e)} noValidate>
          <TextField
            label="Thêm ngành"
            placeholder="vd: Kỹ thuật phần mềm"
            maxLength={80}
            value={name}
            onChange={(e) => setName(e.target.value)}
            error={addError}
          />
          <Button type="submit" disabled={busy}>
            Thêm
          </Button>
        </form>

        {load.status === 'loading' && <Skeleton className="tw:h-24 tw:w-full" />}
        {load.status === 'error' && (
          <ErrorState title="Không tải được danh sách ngành" message={load.message} onRetry={() => void fetchList()} />
        )}
        {load.status === 'ready' && items.length === 0 && (
          <p className={styles.missing}>Chưa có ngành nào. Sinh viên trường này chỉ đăng ký được khi có ít nhất một ngành.</p>
        )}
        {items.length > 0 && (
          <ul className={styles.majors} aria-label="Danh sách ngành">
            {items.map((major) => (
              <li key={major.id} className={styles.major}>
                {renaming?.id === major.id ? (
                  <RenameForm
                    major={major}
                    busy={busy}
                    onCancel={() => setRenaming(null)}
                    onSave={async (value) => {
                      const error = await run(() => universitiesApi.renameMajor(major.id, value), `Đã đổi tên thành ${value}.`);
                      if (!error) setRenaming(null);
                      return error;
                    }}
                  />
                ) : (
                  <>
                    <div className={styles.info}>
                      <span className={styles.majorName}>
                        {major.name}
                        {major.archived && ' (cũ)'}
                      </span>
                      <span className={styles.count}>
                        {major.studentCount} sinh viên{major.archived && ' · không còn trong danh sách chọn'}
                      </span>
                    </div>
                    {!major.archived && (
                      <div className={styles.actions}>
                        <Button variant="ghost" disabled={busy} onClick={() => setRenaming(major)} aria-label={`Đổi tên ngành ${major.name}`}>
                          Đổi tên
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={busy}
                          onClick={() => {
                            setRemoveError(null);
                            setRemoving(major);
                          }}
                          aria-label={`Xóa ngành ${major.name}`}
                        >
                          Xóa
                        </Button>
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {removing && (
        <ConfirmDialog
          title={`Xóa ngành ${removing.name}?`}
          message={`Sinh viên mới sẽ không chọn được ngành này nữa. ${keepOld(removing.studentCount)}`}
          confirmLabel="Xóa ngành"
          isBusy={busy}
          error={removeError}
          onConfirm={() => void remove()}
          onCancel={() => setRemoving(null)}
        />
      )}
    </Modal>
  );
}

function RenameForm({
  major,
  busy,
  onSave,
  onCancel,
}: {
  major: AdminMajor;
  busy: boolean;
  onSave: (name: string) => Promise<string | null>;
  onCancel: () => void;
}) {
  const [value, setValue] = useState(major.name);
  const [error, setError] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const next = value.trim();
    if (next.length < 2) return setError('Tên ngành cần ít nhất 2 ký tự.');
    if (next === major.name) return onCancel();
    setError((await onSave(next)) ?? undefined);
  };

  return (
    <form className={styles.renameForm} onSubmit={(e) => void submit(e)} noValidate>
      <TextField
        label="Tên ngành mới"
        maxLength={80}
        autoFocus
        value={value}
        onChange={(e) => setValue(e.target.value)}
        error={error}
        hint={`Tên mới chỉ áp dụng cho người chọn ngành từ bây giờ. ${keepOld(major.studentCount)}`}
      />
      <div className={styles.formActions}>
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Hủy
        </Button>
        <Button type="submit" disabled={busy}>
          Lưu tên mới
        </Button>
      </div>
    </form>
  );
}
