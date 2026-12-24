import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ApiError, getErrorMessage } from '../../../services/http-client';
import { Button, ErrorState, Modal, Skeleton, TextArea, toast } from '../../../shared/ui';
import { schoolVerificationApi } from '../api';
import type { AdminUniversity } from '../model/school-verification-schemas';
import styles from './UniversityDomains.module.css';

type Load = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; items: AdminUniversity[] };

/** "gm.uit.edu.vn, @UIT.edu.vn\n…" → ["gm.uit.edu.vn", "uit.edu.vn"] */
function parseDomains(text: string): string[] {
  return [...new Set(text.split(/[\s,;]+/).map((d) => d.trim().toLowerCase().replace(/^@/, '')).filter(Boolean))];
}

/** F14 — trang admin "Trường & xác minh": tên miền email sinh viên của từng trường (BR-F14-02). */
export function UniversityDomainsManager() {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [editing, setEditing] = useState<AdminUniversity | null>(null);

  const fetchList = useCallback((signal?: AbortSignal) => {
    setLoad({ status: 'loading' });
    schoolVerificationApi
      .listUniversities(signal)
      .then((items) => setLoad({ status: 'ready', items }))
      .catch((error: unknown) => {
        if (!signal?.aborted) setLoad({ status: 'error', message: getErrorMessage(error) });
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

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Trường &amp; xác minh</h1>
        <p className={styles.description}>
          Sinh viên xác minh trường bằng mã gửi vào email có đuôi dưới đây. Trường chưa có tên miền thì sinh viên chưa
          xác minh được, nên cũng chưa vào được cộng đồng nội bộ của trường.
        </p>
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
                  <p className={styles.missing}>Chưa có tên miền: sinh viên trường này chưa xác minh được.</p>
                )}
              </div>
              <Button variant="secondary" onClick={() => setEditing(u)} aria-label={`Sửa tên miền của ${u.name}`}>
                Sửa tên miền
              </Button>
            </li>
          ))}
        </ul>
      )}

      {editing && <DomainsDialog university={editing} onClose={() => setEditing(null)} onSaved={saved} />}
    </div>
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
    const bad = domains.find((d) => !/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d));
    if (bad) return setError(`“${bad}” không phải tên miền hợp lệ, ví dụ gm.uit.edu.vn.`);
    if (domains.length > 5) return setError('Tối đa 5 tên miền.');
    setBusy(true);
    setError(undefined);
    try {
      onSaved(await schoolVerificationApi.setUniversityDomains(university.id, domains));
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
          hint="Mỗi dòng một tên miền, không cần @. Chỉ email có đúng đuôi này mới xác minh được; tên miền con không được tính."
        />
        <p className={styles.note}>
          Đổi tên miền không ảnh hưởng tới sinh viên đã xác minh trước đó. Để trống nghĩa là tạm ngừng xác minh cho trường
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
