import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, getErrorMessage } from '../../../services/http-client';
import { Button, ConfirmDialog, Modal, useStackedTable } from '../../../shared/ui';
import { useUniversities } from '../../academic';
import { adminApi } from '../api';
import { notifyAdminChanged } from '../hooks/admin-refresh';
import { useCursorList } from '../hooks/useCursorList';
import {
  COMMUNITY_STATUS_LABELS,
  COMMUNITY_STATUSES,
  COMMUNITY_TYPE_LABELS,
  VISIBILITY_LABELS,
  type AdminCommunity,
  type AdminCommunityPage,
  type CommunityAction,
  type CommunityInput,
  type CommunityQuery,
  type CommunityStatus,
  type CommunityType,
  type CommunityVisibility,
} from '../model/admin-schemas';
import { ChangeOwnerModal } from './ChangeOwnerModal';
import styles from './Admin.module.css';
import { AdminHeader, ListEmpty, ListError, ListSkeleton, LoadMoreRow, Pill, shortDateTime, StatusTabs } from './AdminParts';

const TYPES = Object.keys(COMMUNITY_TYPE_LABELS) as CommunityType[];
const VISIBILITIES = Object.keys(VISIBILITY_LABELS) as CommunityVisibility[];

const STATUS_TONE: Record<CommunityStatus, 'amber' | 'green' | 'red' | undefined> = {
  PENDING_APPROVAL: 'amber',
  ACTIVE: 'green',
  ARCHIVED: undefined,
  REJECTED: 'red',
};

/** Thao tác hợp lệ theo trạng thái (BR-F12-11). */
const ACTIONS: Record<CommunityStatus, CommunityAction[]> = {
  PENDING_APPROVAL: ['approve', 'reject'],
  ACTIVE: ['archive'],
  ARCHIVED: ['restore'],
  REJECTED: [],
};

const ACTION_TEXT: Record<CommunityAction, { label: string; title: string; message: (name: string) => string; danger: boolean }> = {
  approve: { label: 'Duyệt', title: 'Duyệt cộng đồng?', message: (n) => `“${n}” sẽ hiển thị với mọi sinh viên phù hợp.`, danger: false },
  reject: { label: 'Từ chối', title: 'Từ chối cộng đồng?', message: (n) => `“${n}” sẽ không được tạo. Người đề xuất vẫn xem được trạng thái bị từ chối.`, danger: true },
  archive: { label: 'Lưu trữ', title: 'Lưu trữ cộng đồng?', message: (n) => `“${n}” sẽ ẩn với mọi người. Thành viên được giữ lại để khôi phục sau.`, danger: true },
  restore: { label: 'Khôi phục', title: 'Khôi phục cộng đồng?', message: (n) => `“${n}” sẽ hoạt động trở lại cùng các thành viên cũ.`, danger: false },
};

function readQuery(params: URLSearchParams): CommunityQuery {
  const status = params.get('status');
  const type = params.get('type');
  return {
    q: params.get('q') ?? '',
    type: TYPES.find((t) => t === type) ?? '',
    status: COMMUNITY_STATUSES.find((s) => s === status) ?? '',
  };
}

/** Trang "Quản lý nhóm & Cộng đồng" (US-F12-05). Bộ lọc trên URL: ?status=&type=&q=. */
export function CommunityManager() {
  const tableRef = useStackedTable();
  const [params, setParams] = useSearchParams();
  const query = readQuery(params);
  const [version, setVersion] = useState(0);
  const list = useCursorList<AdminCommunity, AdminCommunityPage>(`${JSON.stringify(query)}:${version}`, (cursor, signal) =>
    adminApi.listCommunities({ ...query, cursor }, signal),
  );
  const [pending, setPending] = useState<{ community: AdminCommunity; action: CommunityAction } | null>(null);
  const [form, setForm] = useState<{ mode: 'create' } | { mode: 'edit'; community: AdminCommunity } | null>(null);
  const [ownerOf, setOwnerOf] = useState<AdminCommunity | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setParam = (key: string, value: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    });

  const confirm = async () => {
    if (!pending) return;
    setBusy(true);
    setError(null);
    try {
      await adminApi.changeCommunityStatus(pending.community.id, pending.action);
      setPending(null);
      setVersion((v) => v + 1); // đổi trạng thái thì cộng đồng chuyển tab và số đếm đổi
      notifyAdminChanged();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const counts = list.state.status === 'success' ? list.state.first.counts : null;
  const items = list.state.status === 'success' ? list.state.items : [];
  const text = pending && ACTION_TEXT[pending.action];

  return (
    <div className={styles.page}>
      <AdminHeader
        title="Quản lý nhóm & Cộng đồng"
        description="Duyệt cộng đồng trường do sinh viên đề xuất, tạo và sửa cộng đồng, lưu trữ cộng đồng không còn dùng."
        actions={<Button onClick={() => setForm({ mode: 'create' })}>Tạo cộng đồng</Button>}
      />
      <div className={styles.toolbar}>
        <StatusTabs
          label="Lọc theo trạng thái cộng đồng"
          value={query.status}
          onChange={(value) => setParam('status', value || null)}
          options={[
            { value: '', label: 'Tất cả' },
            ...COMMUNITY_STATUSES.map((s) => ({ value: s, label: COMMUNITY_STATUS_LABELS[s], count: counts?.[s] })),
          ]}
        />
        <select className={styles.select} aria-label="Lọc theo loại cộng đồng" value={query.type} onChange={(event) => setParam('type', event.target.value || null)}>
          <option value="">Mọi loại</option>
          {TYPES.map((t) => (
            <option key={t} value={t}>
              {COMMUNITY_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
        <input
          type="search"
          className={styles.search}
          aria-label="Tìm cộng đồng"
          placeholder="Tìm theo tên, mã môn hoặc trường…"
          defaultValue={query.q}
          onKeyDown={(event) => {
            if (event.key === 'Enter') setParam('q', event.currentTarget.value.trim() || null);
          }}
          onBlur={(event) => setParam('q', event.currentTarget.value.trim() || null)}
        />
      </div>

      <section className={styles.tableCard}>
        {list.state.status === 'loading' && <ListSkeleton label="Đang tải cộng đồng" />}
        {list.state.status === 'error' && <ListError title="Không tải được cộng đồng" message={list.state.message} onRetry={list.retry} />}
        {list.state.status === 'success' &&
          (items.length === 0 ? (
            <ListEmpty
              title={query.status === 'PENDING_APPROVAL' ? 'Không có cộng đồng nào chờ duyệt' : 'Không có cộng đồng phù hợp'}
              hint="Thử đổi bộ lọc hoặc từ khóa."
            />
          ) : (
            <>
              <div className={styles.tableScroll}>
                <table ref={tableRef} className={styles.table} aria-label="Danh sách cộng đồng">
                  <thead>
                    <tr>
                      <th scope="col">Cộng đồng</th>
                      <th scope="col">Loại</th>
                      <th scope="col">Người tạo</th>
                      <th scope="col" className={styles.num}>
                        Thành viên
                      </th>
                      <th scope="col" className={styles.num}>
                        Bài
                      </th>
                      <th scope="col">Trạng thái</th>
                      <th scope="col" data-label="">
                        <span className={styles.srOnly}>Thao tác</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((c) => (
                      <tr key={c.id}>
                        <td>
                          <div className={styles.cellMain}>
                            {c.status === 'ACTIVE' ? (
                              <Link to={`/communities/${c.id}`} className={styles.cellTitle} target="_blank" rel="noreferrer">
                                {c.name}
                              </Link>
                            ) : (
                              <span className={styles.cellTitle}>{c.name}</span>
                            )}
                            <span className={styles.muted}>
                              {[c.university?.name, c.subjectCode, VISIBILITY_LABELS[c.visibility]].filter(Boolean).join(' • ')}
                            </span>
                            {c.description && <span className={styles.clamp}>{c.description}</span>}
                          </div>
                        </td>
                        <td className={styles.nowrap}>{COMMUNITY_TYPE_LABELS[c.type]}</td>
                        <td>
                          {c.createdBy.fullName}
                          <span className={`${styles.muted} ${styles.block}`}>
                            {shortDateTime(c.createdAt)}
                          </span>
                          {c.owner?.id !== c.createdBy.id && (
                            <span className={`${styles.muted} ${styles.block}`}>{c.owner ? `Chủ hiện tại: ${c.owner.fullName}` : 'Chưa có chủ'}</span>
                          )}
                        </td>
                        <td className={styles.num}>{c.memberCount}</td>
                        <td className={styles.num}>{c.postCount}</td>
                        <td>
                          <Pill tone={STATUS_TONE[c.status]}>{COMMUNITY_STATUS_LABELS[c.status]}</Pill>
                        </td>
                        <td>
                          <div className={styles.rowActions}>
                            {c.status === 'ACTIVE' && (
                              <button type="button" className={styles.textBtn} onClick={() => setForm({ mode: 'edit', community: c })} aria-label={`Sửa ${c.name}`}>
                                Sửa
                              </button>
                            )}
                            {c.status === 'ACTIVE' && (
                              <button type="button" className={styles.textBtn} onClick={() => setOwnerOf(c)} aria-label={`Đổi chủ ${c.name}`}>
                                Đổi chủ
                              </button>
                            )}
                            {ACTIONS[c.status].map((action) => (
                              <button
                                key={action}
                                type="button"
                                className={`${styles.textBtn} ${ACTION_TEXT[action].danger ? styles.textBtnDanger : styles.textBtnPrimary}`}
                                onClick={() => {
                                  setError(null);
                                  setPending({ community: c, action });
                                }}
                                aria-label={`${ACTION_TEXT[action].label} ${c.name}`}
                              >
                                {ACTION_TEXT[action].label}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <LoadMoreRow hasMore={Boolean(list.state.nextCursor)} loading={list.loadingMore} error={list.moreError} onMore={() => void list.loadMore()} />
            </>
          ))}
      </section>

      {pending && text && (
        <ConfirmDialog
          title={text.title}
          message={text.message(pending.community.name)}
          confirmLabel={text.label}
          isBusy={busy}
          error={error}
          onConfirm={() => void confirm()}
          onCancel={() => setPending(null)}
        />
      )}
      {ownerOf && (
        <ChangeOwnerModal
          community={ownerOf}
          onClose={() => setOwnerOf(null)}
          onChanged={() => {
            setOwnerOf(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
      {form && (
        <CommunityFormModal
          community={form.mode === 'edit' ? form.community : null}
          onClose={() => setForm(null)}
          onSaved={() => {
            setForm(null);
            setVersion((v) => v + 1);
            notifyAdminChanged();
          }}
        />
      )}
    </div>
  );
}

const EMPTY_INPUT: CommunityInput = { name: '', description: '', type: 'INTEREST', visibility: 'PUBLIC', universityId: '', subjectCode: '' };

/** Tạo (POST /communities) hoặc sửa (PATCH /communities/:id) bằng API của F03. Sửa không đổi loại và trường. */
function CommunityFormModal({ community, onClose, onSaved }: { community: AdminCommunity | null; onClose: () => void; onSaved: () => void }) {
  const isEdit = community !== null;
  const [values, setValues] = useState<CommunityInput>(
    community
      ? { name: community.name, description: community.description, type: community.type, visibility: community.visibility, universityId: community.university?.id ?? '', subjectCode: community.subjectCode ?? '' }
      : EMPTY_INPUT,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { state: universities } = useUniversities();
  const set = <K extends keyof CommunityInput>(key: K, value: CommunityInput[K]) => setValues((v) => ({ ...v, [key]: value }));
  const needsUniversity = values.type !== 'INTEREST';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setFieldErrors({});
    try {
      if (isEdit) await adminApi.updateCommunity(community.id, values);
      else await adminApi.createCommunity(values);
      onSaved();
    } catch (err) {
      setError(getErrorMessage(err));
      if (err instanceof ApiError) setFieldErrors(err.fieldErrors);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={isEdit ? `Sửa “${community.name}”` : 'Tạo cộng đồng'} onClose={onClose} isBusy={busy}>
      <form className={styles.form} onSubmit={(event) => void submit(event)} noValidate>
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Tên cộng đồng</span>
          <input className={styles.input} value={values.name} maxLength={80} required onChange={(event) => set('name', event.target.value)} aria-invalid={Boolean(fieldErrors.name) || undefined} />
          {fieldErrors.name && <span className={styles.fieldError}>{fieldErrors.name}</span>}
        </label>
        <div className={styles.formRow}>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Loại</span>
            <select className={styles.select} value={values.type} disabled={isEdit} onChange={(event) => set('type', event.target.value as CommunityType)}>
              {TYPES.map((t) => (
                <option key={t} value={t}>
                  {COMMUNITY_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Phạm vi</span>
            <select className={styles.select} value={values.visibility} onChange={(event) => set('visibility', event.target.value as CommunityVisibility)}>
              {VISIBILITIES.map((v) => (
                <option key={v} value={v}>
                  {VISIBILITY_LABELS[v]}
                </option>
              ))}
            </select>
            {fieldErrors.visibility && <span className={styles.fieldError}>{fieldErrors.visibility}</span>}
          </label>
        </div>
        {!isEdit && (
          <div className={styles.formRow}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Trường {needsUniversity ? '' : '(tùy chọn)'}</span>
              <select className={styles.select} value={values.universityId} onChange={(event) => set('universityId', event.target.value)}>
                <option value="">{universities.status === 'loading' ? 'Đang tải…' : 'Chọn trường'}</option>
                {universities.status === 'success' &&
                  universities.data.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name}
                    </option>
                  ))}
              </select>
              {fieldErrors.universityId && <span className={styles.fieldError}>{fieldErrors.universityId}</span>}
            </label>
            {values.type === 'SUBJECT' && (
              <label className={styles.field}>
                <span className={styles.fieldLabel}>Mã môn</span>
                <input className={styles.input} value={values.subjectCode} maxLength={20} placeholder="vd: IT204" onChange={(event) => set('subjectCode', event.target.value)} />
              </label>
            )}
          </div>
        )}
        <label className={styles.field}>
          <span className={styles.fieldLabel}>Mô tả</span>
          <textarea className={styles.textarea} value={values.description} maxLength={1000} onChange={(event) => set('description', event.target.value)} />
        </label>
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}
        <div className={styles.detailActions}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Hủy
          </Button>
          <Button type="submit" isLoading={busy}>
            {isEdit ? 'Lưu thay đổi' : 'Tạo cộng đồng'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
