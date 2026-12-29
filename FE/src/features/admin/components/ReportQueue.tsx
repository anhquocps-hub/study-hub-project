import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import { Avatar, Button, ConfirmDialog, useStackedTable } from '../../../shared/ui';
import { adminApi } from '../api';
import { notifyAdminChanged } from '../hooks/admin-refresh';
import { useCursorList } from '../hooks/useCursorList';
import {
  actionLabel,
  REASON_LABELS,
  REPORT_STATUS_LABELS,
  REPORT_TARGET_TYPES,
  TARGET_LABELS,
  type AdminReport,
  type AdminReportPage,
  type ModerationAction,
  type ReportQuery,
  type ReportStatus,
  type ReportStatusFilter,
} from '../model/admin-schemas';
import styles from './Admin.module.css';
import { AdminHeader, ListEmpty, ListError, ListSkeleton, LoadMoreRow, Pill, shortDateTime, StatusTabs } from './AdminParts';

const STATUS_TONE: Record<ReportStatus, 'red' | 'amber' | 'green' | undefined> = {
  PENDING: 'red',
  REVIEWED: 'amber',
  RESOLVED: 'green',
  REJECTED: undefined,
};

const STATUS_FILTERS: ReportStatusFilter[] = ['OPEN', 'PENDING', 'REVIEWED', 'RESOLVED', 'REJECTED', ''];

function readQuery(params: URLSearchParams): ReportQuery {
  const status = params.get('status');
  const type = params.get('type');
  return {
    status: status === null ? 'OPEN' : (STATUS_FILTERS.find((s) => s === status) ?? 'OPEN'),
    targetType: REPORT_TARGET_TYPES.find((t) => t === type) ?? '',
  };
}

const isOpen = (r: AdminReport) => r.status === 'PENDING' || r.status === 'REVIEWED';

/** Trang "Xử lý báo cáo vi phạm" (US-F12-03). Bộ lọc nằm trên URL: ?status=&type=&report=. */
export function ReportQueue() {
  const tableRef = useStackedTable();
  const [params, setParams] = useSearchParams();
  const query = readQuery(params);
  const selectedId = params.get('report');
  const list = useCursorList<AdminReport, AdminReportPage>(JSON.stringify(query), (cursor, signal) =>
    adminApi.listReports({ ...query, cursor }, signal),
  );
  // Báo cáo vừa xử lý có thể rơi khỏi bộ lọc hiện tại: giữ bản mới nhất để bảng chi tiết vẫn hiện.
  const [latest, setLatest] = useState<AdminReport | null>(null);

  const setParam = (key: string, value: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === null) next.delete(key);
      else next.set(key, value);
      return next;
    });

  const items = list.state.status === 'success' ? list.state.items : [];
  const selected = (latest?.id === selectedId ? latest : null) ?? items.find((r) => r.id === selectedId) ?? null;
  const counts = list.state.status === 'success' ? list.state.first.counts : null;

  const onChanged = (report: AdminReport) => {
    setLatest(report);
    list.retry(); // xử lý một báo cáo đóng luôn các báo cáo cùng đối tượng (BR-F12-07)
    notifyAdminChanged();
  };

  return (
    <div className={styles.page}>
      <AdminHeader
        title="Xử lý báo cáo vi phạm"
        description="Xem nội dung bị báo cáo, rồi xử lý kèm hành động hoặc bác bỏ. Xử lý một báo cáo sẽ đóng mọi báo cáo đang mở của cùng nội dung."
      />
      <div className={styles.toolbar}>
        <StatusTabs
          label="Lọc theo trạng thái"
          value={query.status}
          onChange={(value) => setParam('status', value === 'OPEN' ? null : value)}
          options={[
            { value: 'OPEN', label: 'Đang mở', count: counts ? counts.PENDING + counts.REVIEWED : undefined },
            { value: 'PENDING', label: REPORT_STATUS_LABELS.PENDING, count: counts?.PENDING },
            { value: 'REVIEWED', label: REPORT_STATUS_LABELS.REVIEWED, count: counts?.REVIEWED },
            { value: 'RESOLVED', label: REPORT_STATUS_LABELS.RESOLVED, count: counts?.RESOLVED },
            { value: 'REJECTED', label: REPORT_STATUS_LABELS.REJECTED, count: counts?.REJECTED },
            { value: '', label: 'Tất cả' },
          ]}
        />
        <select
          className={styles.select}
          aria-label="Lọc theo loại nội dung"
          value={query.targetType}
          onChange={(event) => setParam('type', event.target.value || null)}
        >
          <option value="">Mọi loại nội dung</option>
          {REPORT_TARGET_TYPES.map((t) => (
            <option key={t} value={t}>
              {TARGET_LABELS[t]}
            </option>
          ))}
        </select>
      </div>

      <div className={styles.twoCol}>
        <section className={styles.tableCard}>
          {list.state.status === 'loading' && <ListSkeleton label="Đang tải báo cáo" />}
          {list.state.status === 'error' && <ListError title="Không tải được báo cáo" message={list.state.message} onRetry={list.retry} />}
          {list.state.status === 'success' &&
            (items.length === 0 ? (
              <ListEmpty title="Không có báo cáo nào" hint={query.status === 'OPEN' ? 'Mọi báo cáo đã được xử lý.' : 'Thử đổi bộ lọc.'} />
            ) : (
              <>
                <div className={styles.tableScroll}>
                  <table ref={tableRef} className={styles.table} aria-label="Danh sách báo cáo">
                    <thead>
                      <tr>
                        <th scope="col">Nội dung bị báo cáo</th>
                        <th scope="col">Lý do</th>
                        <th scope="col">Người báo cáo</th>
                        <th scope="col">Thời gian</th>
                        <th scope="col">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((r) => (
                        <tr key={r.id} className={r.id === selectedId ? `${styles.rowButton} ${styles.rowSelected}` : styles.rowButton} onClick={() => setParam('report', r.id)}>
                          <td>
                            <div className={styles.cellMain}>
                              <button type="button" className={`${styles.cellTitle} ${styles.linkButton}`} onClick={() => setParam('report', r.id)} aria-label={`Xem báo cáo: ${r.target.label}`}>
                                {r.target.label}
                              </button>
                              <span className={styles.muted}>
                                {TARGET_LABELS[r.targetType]}
                                {r.openReportsOnTarget > 1 && ` • ${r.openReportsOnTarget} báo cáo đang mở`}
                              </span>
                            </div>
                          </td>
                          <td className={styles.nowrap}>{REASON_LABELS[r.reason]}</td>
                          <td className={styles.nowrap}>{r.reporter.fullName}</td>
                          <td className={styles.nowrap}>{shortDateTime(r.createdAt)}</td>
                          <td>
                            <Pill tone={STATUS_TONE[r.status]}>{REPORT_STATUS_LABELS[r.status]}</Pill>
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
        {selected ? (
          <ReportDetail key={`${selected.id}:${selected.status}`} report={selected} onChanged={onChanged} onClose={() => setParam('report', null)} />
        ) : (
          <aside className={styles.detail}>
            <p className={styles.muted}>Chọn một báo cáo để xem chi tiết và xử lý.</p>
          </aside>
        )}
      </div>
    </div>
  );
}

type Pending = { kind: 'resolve'; action: ModerationAction } | { kind: 'reject' };

const CONFIRM: Record<ModerationAction | 'reject', { title: string; message: string; label: string }> = {
  NONE: { title: 'Xử lý báo cáo?', message: 'Báo cáo được đóng, nội dung giữ nguyên.', label: 'Xử lý' },
  REMOVE_CONTENT: { title: 'Gỡ nội dung?', message: 'Nội dung sẽ biến mất với mọi người. Bài viết có thể khôi phục ở trang Kiểm duyệt bài.', label: 'Gỡ nội dung' },
  BAN_USER: { title: 'Khóa tài khoản?', message: 'Người này sẽ bị đăng xuất ngay và không đăng nhập lại được cho tới khi được mở khóa.', label: 'Khóa tài khoản' },
  CLOSE_SPACE: { title: 'Đóng nhóm?', message: 'Thành viên không gửi được tin nhắn nữa và bài tuyển của nhóm ngừng nhận người.', label: 'Đóng nhóm' },
  reject: { title: 'Bác bỏ báo cáo?', message: 'Báo cáo này được đóng, không có hành động nào. Các báo cáo khác của cùng nội dung vẫn mở.', label: 'Bác bỏ' },
};

const REMOVE_PROFILE_IMAGES = {
  title: 'Gỡ ảnh hồ sơ?',
  message: 'Ảnh đại diện và ảnh bìa của người này bị xóa hẳn, hồ sơ quay về ảnh mặc định. Tài khoản vẫn hoạt động.',
  label: 'Gỡ ảnh hồ sơ',
};

function ReportDetail({ report, onChanged, onClose }: { report: AdminReport; onChanged: (r: AdminReport) => void; onClose: () => void }) {
  const [action, setAction] = useState<ModerationAction>(report.allowedActions[1] ?? 'NONE');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const open = isOpen(report);
  const { target } = report;

  useEffect(() => setError(null), [report.id]);

  // Màn hẹp: chi tiết nằm dưới danh sách, phải cuộn tới thì mới thấy là đã mở
  const detailRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (window.innerWidth < 1024) detailRef.current?.scrollIntoView?.({ block: 'start' });
  }, []);

  const run = async (task: () => Promise<AdminReport>) => {
    setBusy(true);
    setError(null);
    try {
      onChanged(await task());
      setPending(null);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const confirm = () => {
    if (!pending) return;
    void run(() => (pending.kind === 'reject' ? adminApi.rejectReport(report.id, note) : adminApi.resolveReport(report.id, pending.action, note)));
  };
  const text =
    pending &&
    (pending.kind === 'resolve' && pending.action === 'REMOVE_CONTENT' && report.targetType === 'USER'
      ? REMOVE_PROFILE_IMAGES
      : CONFIRM[pending.kind === 'reject' ? 'reject' : pending.action]);

  return (
    <aside ref={detailRef} className={styles.detail} aria-labelledby="report-detail-title">
      <div className={styles.detailHead}>
        <div>
          <p className={styles.muted}>
            {TARGET_LABELS[report.targetType]} • {REASON_LABELS[report.reason]}
          </p>
          <h2 id="report-detail-title" className={styles.cardTitle}>
            {target.label}
          </h2>
        </div>
        <button type="button" className={styles.textBtn} onClick={onClose} aria-label="Đóng chi tiết báo cáo">
          Đóng
        </button>
      </div>

      {target.excerpt && <p className={styles.quote}>{target.excerpt}</p>}

      <dl className={styles.facts}>
        <dt>Tác giả</dt>
        <dd>
          {target.author ? (
            <span className={styles.inlinePerson}>
              <Avatar name={target.author.fullName} src={target.author.avatarUrl} className={styles.tinyAvatar} />
              <Link to={`/users/${target.author.id}`} className={styles.link}>
                {target.author.fullName}
              </Link>
            </span>
          ) : (
            '—'
          )}
        </dd>
        <dt>Tình trạng</dt>
        <dd>
          {!target.exists ? (
            <Pill>Đã bị xóa</Pill>
          ) : target.removed ? (
            <Pill tone="red">{report.targetType === 'USER' ? 'Đã bị khóa' : report.targetType === 'SPACE' ? 'Đã đóng' : 'Đã gỡ'}</Pill>
          ) : (
            <Pill tone="green">Đang hiển thị</Pill>
          )}
          {target.link && target.exists && !target.removed && (
            <>
              {' '}
              <Link to={target.link} className={styles.link} target="_blank" rel="noreferrer">
                Mở nội dung
              </Link>
            </>
          )}
        </dd>
        <dt>Người báo cáo</dt>
        <dd>
          {report.reporter.fullName} • {shortDateTime(report.createdAt)}
        </dd>
        {report.description && (
          <>
            <dt>Mô tả</dt>
            <dd>{report.description}</dd>
          </>
        )}
        <dt>Báo cáo mở</dt>
        <dd>{report.openReportsOnTarget} báo cáo cho nội dung này</dd>
        <dt>Trạng thái</dt>
        <dd>
          <Pill tone={STATUS_TONE[report.status]}>{REPORT_STATUS_LABELS[report.status]}</Pill>
        </dd>
        {report.handledBy && (
          <>
            <dt>Người xử lý</dt>
            <dd>
              {report.handledBy.fullName}
              {report.handledAt && ` • ${shortDateTime(report.handledAt)}`}
            </dd>
          </>
        )}
        {report.action && (
          <>
            <dt>Hành động</dt>
            <dd>{actionLabel(report.action, report.targetType)}</dd>
          </>
        )}
        {report.resolutionNote && (
          <>
            <dt>Ghi chú</dt>
            <dd>{report.resolutionNote}</dd>
          </>
        )}
      </dl>

      {open && (
        <>
          <fieldset className={styles.radioList}>
            <legend className={styles.fieldLabel}>Hành động khi xử lý</legend>
            {report.allowedActions.map((a) => (
              <label key={a} className={styles.radio}>
                <input type="radio" name={`action-${report.id}`} value={a} checked={action === a} onChange={() => setAction(a)} />
                {actionLabel(a, report.targetType)}
              </label>
            ))}
          </fieldset>
          <label className={styles.field}>
            <span className={styles.fieldLabel}>Ghi chú (tùy chọn)</span>
            <textarea className={styles.textarea} value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} placeholder="vd: Bài quảng cáo bán đề thi" />
          </label>
          {error && !pending && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
          <div className={styles.detailActions}>
            {report.status === 'PENDING' && (
              <Button variant="ghost" disabled={busy} onClick={() => void run(() => adminApi.reviewReport(report.id))}>
                Đánh dấu đã xem
              </Button>
            )}
            <Button variant="secondary" disabled={busy} onClick={() => setPending({ kind: 'reject' })}>
              Bác bỏ
            </Button>
            <Button variant={action === 'NONE' ? 'primary' : 'danger'} disabled={busy} onClick={() => setPending({ kind: 'resolve', action })}>
              Xử lý
            </Button>
          </div>
        </>
      )}

      {text && (
        <ConfirmDialog title={text.title} message={text.message} confirmLabel={text.label} isBusy={busy} error={error} onConfirm={confirm} onCancel={() => setPending(null)} />
      )}
    </aside>
  );
}

