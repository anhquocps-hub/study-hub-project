import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, getErrorMessage } from '../../../services/http-client';
import { Button, ErrorState, Modal, Skeleton, TextArea, TextField, toast } from '../../../shared/ui';
import { universitiesApi } from '../api';
import { domainsError, parseDomains, type AdminUniversity } from '../model/university-schemas';
import { MajorsDialog } from './MajorsDialog';
import styles from './UniversityManager.module.css';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; items: AdminUniversity[] };

/** F14b — trang admin "Trường": thêm trường, tên miền email sinh viên và ngành của từng trường. */
export function UniversityManager() {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [editing, setEditing] = useState<AdminUniversity | null>(null);
  const [majorsOf, setMajorsOf] = useState<AdminUniversity | null>(null);
  const [adding, setAdding] = useState(false);

  const fetchList = useCallback((signal?: AbortSignal, silent = false) => {
    if (!silent) setLoad({ status: 'loading' });
    universitiesApi
      .listUniversities(signal)
      .then((items) => setLoad({ status: 'ready', items }))
      .catch((error: unknown) => {
        if (!signal?.aborted && !silent) setLoad({ status: 'error', message: getErrorMessage(error) });
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchList(controller.signal);
    return () => controller.abort();
  }, [fetchList]);

  const saved = (row: AdminUniversity) => {
    setLoad((current) =>
      current.status === 'ready' ? { status: 'ready', items: current.items.map((u) => (u.id === row.id ? row : u)) } : current,
    );
    setEditing(null);
    toast.success(`Đã lưu tên miền email của ${row.name}.`);
  };

  /** Thêm xong thì mở luôn danh sách ngành: chưa có ngành thì trường chưa mở đăng ký (BR-F14b-15). */
  const added = (row: AdminUniversity) => {
    setAdding(false);
    fetchList(undefined, true);
    setMajorsOf(row);
    toast.success(`Đã thêm ${row.name}. Hãy thêm ngành để mở đăng ký.`);
  };

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div className={styles.info}>
          <h1 className={styles.title}>Trường</h1>
          <p className={styles.description}>
            Chỉ email có đuôi dưới đây mới đăng ký được, và người đăng ký được tính là sinh viên của trường đó. Trường cần
            có ít nhất một tên miền và một ngành thì mới mở đăng ký.
          </p>
        </div>
        <Button onClick={() => setAdding(true)}>Thêm trường</Button>
      </header>

      {load.status === 'loading' && (
        <div className={styles.list} aria-busy="true" aria-label="Đang tải danh sách trường">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="tw:h-24 tw:w-full" />
          ))}
        </div>
      )}
      {load.status === 'error' && <ErrorState title="Không tải được danh sách trường" message={load.message} onRetry={() => fetchList()} />}
      {load.status === 'ready' && (
        <ul className={styles.list}>
          {load.items.map((u) => (
            <li key={u.id} className={styles.row}>
              <div className={styles.info}>
                <h2 className={styles.name}>{u.name}</h2>
                <p className={styles.count}>{u.verifiedCount} sinh viên đã xác minh</p>
                {u.emailDomains.length > 0 ? (
                  <ul className={styles.domains} aria-label={`Tên miền email của ${u.name}`}>
                    {u.emailDomains.map((d) => (
                      <li key={d} className={styles.domain}>
                        @{d}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.missing}>Chưa có tên miền, chưa mở đăng ký.</p>
                )}
                {u.majorCount === 0 && <p className={styles.missing}>Chưa có ngành, chưa mở đăng ký.</p>}
              </div>
              <div className={styles.actions}>
                <Button variant="secondary" onClick={() => setMajorsOf(u)} aria-label={`Ngành của ${u.name}`}>
                  Ngành ({u.majorCount})
                </Button>
                <Button variant="secondary" onClick={() => setEditing(u)} aria-label={`Sửa tên miền của ${u.name}`}>
                  Sửa tên miền
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && <DomainsDialog university={editing} onClose={() => setEditing(null)} onSaved={saved} />}
      {adding && <AddUniversityDialog onClose={() => setAdding(false)} onAdded={added} />}
      {majorsOf && (
        <MajorsDialog university={majorsOf} onClose={() => setMajorsOf(null)} onChanged={() => fetchList(undefined, true)} />
      )}
    </div>
  );
}

function AddUniversityDialog({ onClose, onAdded }: { onClose: () => void; onAdded: (row: AdminUniversity) => void }) {
  const [values, setValues] = useState({ name: '', shortName: '', domains: '' });
  const [errors, setErrors] = useState<Partial<Record<'name' | 'shortName' | 'emailDomains' | 'form', string>>>({});
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const name = values.name.trim();
    const shortName = values.shortName.trim();
    const emailDomains = parseDomains(values.domains);
    const next = {
      name: name.length < 5 ? 'Tên trường cần ít nhất 5 ký tự.' : undefined,
      shortName: /^[A-Za-z0-9]{2,12}$/.test(shortName) ? undefined : 'Gồm 2–12 chữ cái không dấu hoặc số, ví dụ UIT.',
      emailDomains: (emailDomains.length === 0 ? 'Cần ít nhất một tên miền email.' : domainsError(emailDomains)) ?? undefined,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setBusy(true);
    try {
      onAdded(await universitiesApi.createUniversity({ name, shortName, emailDomains }));
    } catch (err) {
      const fields = err instanceof ApiError ? err.fieldErrors : {};
      setErrors(Object.keys(fields).length > 0 ? fields : { form: getErrorMessage(err) });
      setBusy(false);
    }
  };

  const set = (key: keyof typeof values) => (event: { target: { value: string } }) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));

  return (
    <Modal title="Thêm trường" onClose={onClose} isBusy={busy}>
      <form className={styles.form} onSubmit={(e) => void submit(e)} noValidate>
        {errors.form && <p className={styles.missing} role="alert">{errors.form}</p>}
        <TextField label="Tên trường" required maxLength={120} placeholder="vd: ĐH Công nghệ Thông tin – ĐHQG-HCM" value={values.name} onChange={set('name')} error={errors.name} />
        <TextField
          label="Tên viết tắt"
          required
          maxLength={12}
          placeholder="vd: UIT"
          value={values.shortName}
          onChange={set('shortName')}
          error={errors.shortName}
          hint="Hiện trên thẻ bài và cộng đồng. Không đổi được về sau."
        />
        <TextArea
          label="Tên miền email sinh viên"
          required
          rows={3}
          placeholder="gm.uit.edu.vn"
          value={values.domains}
          onChange={set('domains')}
          error={errors.emailDomains}
          hint="Mỗi dòng một tên miền, không cần @. Hãy kiểm tra trên trang web của trường trước khi thêm."
        />
        <div className={styles.formActions}>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" isLoading={busy} loadingText="Đang thêm…">
            Thêm trường
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DomainsDialog({
  university,
  onClose,
  onSaved,
}: {
  university: AdminUniversity;
  onClose: () => void;
  onSaved: (row: AdminUniversity) => void;
}) {
  const [text, setText] = useState(university.emailDomains.join('\n'));
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const domains = parseDomains(text);
    const bad = domainsError(domains);
    if (bad) return setError(bad);
    setBusy(true);
    setError(undefined);
    try {
      onSaved(await universitiesApi.setUniversityDomains(university.id, domains));
    } catch (err) {
      setError(err instanceof ApiError ? (Object.values(err.fieldErrors)[0] ?? err.message) : getErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Modal title={`Tên miền email · ${university.name}`} onClose={onClose} isBusy={busy}>
      <form className={styles.form} onSubmit={(e) => void submit(e)} noValidate>
        <TextArea
          label="Tên miền email sinh viên"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          error={error}
          hint="Mỗi dòng một tên miền, không cần @. Chỉ email có đúng đuôi này mới đăng ký được; tên miền con không được tính."
        />
        <p className={styles.note}>
          Đổi tên miền không ảnh hưởng tới sinh viên đã có tài khoản. Để trống nghĩa là tạm ngừng nhận đăng ký của trường
          này.
        </p>
        <div className={styles.formActions}>
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" isLoading={busy} loadingText="Đang lưu…">
            Lưu tên miền
          </Button>
        </div>
      </form>
    </Modal>
  );
}
