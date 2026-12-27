import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import { ConfirmDialog, ErrorState, Skeleton } from '../../../shared/ui';
import { useAuth } from '../../auth';
import { adminUsersApi } from '../api';
import { useDirectoryStats } from '../hooks/useDirectoryStats';
import { useUserList } from '../hooks/useUserList';
import { useUserListQuery } from '../hooks/useUserListQuery';
import { TEMP_BAN_DAYS, type AdminUser, type UserListQuery, type UserPatchResult } from '../model/admin-user-schemas';
import { usersToCsv } from '../model/csv';
import { formatDateTime } from '../model/format';
import { BulkActionBar } from './BulkActionBar';
import { DirectoryHeader } from './DirectoryHeader';
import { DirectoryStatsGrid } from './DirectoryStatsGrid';
import { Pagination } from './Pagination';
import { UserDrawer } from './UserDrawer';
import { UserFilters } from './UserFilters';
import { UserRowActions } from './UserRowActions';
import { UserTable } from './UserTable';
import styles from './UserDirectory.module.css';

type PendingAction =
  | { kind: 'status' | 'role' | 'tempBan'; user: AdminUser }
  | { kind: 'bulkTempBan'; users: AdminUser[] };

/** Ngày giờ hết hạn của lần tạm khóa bắt đầu từ bây giờ, để ghi trong hộp xác nhận. */
function tempBanEnd() {
  const { date, time } = formatDateTime(new Date(Date.now() + TEMP_BAN_DAYS * 86_400_000).toISOString());
  return `${time.slice(0, 5)} ${date}`;
}

/** Nội dung hộp thoại xác nhận cho từng thao tác. */
function describeAction(action: PendingAction) {
  if (action.kind === 'bulkTempBan') {
    return {
      title: `Tạm khóa ${action.users.length} tài khoản?`,
      message: `Các tài khoản đã chọn sẽ không đăng nhập được tới ${tempBanEnd()}, sau đó tự mở. Tài khoản của chính bạn (nếu có chọn) được bỏ qua.`,
      confirmLabel: `Tạm khóa ${TEMP_BAN_DAYS} ngày`,
    };
  }
  const { kind, user } = action;
  const name = user.fullName;
  if (kind === 'tempBan') {
    return {
      title: `Tạm khóa ${TEMP_BAN_DAYS} ngày?`,
      message: `${name} sẽ không đăng nhập được tới ${tempBanEnd()}. Sau đó tài khoản tự mở, hoặc bạn mở khóa sớm bằng nút ổ khóa.`,
      confirmLabel: `Tạm khóa ${TEMP_BAN_DAYS} ngày`,
    };
  }
  if (kind === 'status') {
    return user.status === 'BANNED'
      ? {
          title: 'Mở khóa tài khoản?',
          message: `${name} sẽ đăng nhập và sử dụng UniSpace bình thường trở lại.`,
          confirmLabel: 'Mở khóa',
        }
      : {
          title: 'Khóa tài khoản?',
          message: `Tài khoản của ${name} sẽ không đăng nhập được cho tới khi được mở khóa.`,
          confirmLabel: 'Khóa tài khoản',
        };
  }
  return user.role === 'ADMIN'
    ? {
        title: 'Bỏ quyền Quản trị viên?',
        message: `${name} sẽ trở về tài khoản sinh viên thường và không vào được khu vực quản trị.`,
        confirmLabel: 'Bỏ quyền',
      }
    : {
        title: 'Cấp quyền Quản trị viên?',
        message: `${name} sẽ vào được khu vực quản trị và thao tác được trên tài khoản người khác.`,
        confirmLabel: 'Cấp quyền',
      };
}

function TableSkeleton() {
  return (
    <div className={styles.tableSkeleton} aria-label="Đang tải danh sách người dùng" role="status">
      {Array.from({ length: 6 }, (_, index) => (
        <Skeleton key={index} height="56px" />
      ))}
    </div>
  );
}

/** Trang Admin quản lý người dùng (Figma 25:5350). */
export function UserDirectory() {
  const { user: me } = useAuth();
  const { query, setQuery } = useUserListQuery();
  const { state, retry } = useUserList(query);
  const { state: statsState } = useDirectoryStats();
  const [params, setParams] = useSearchParams();
  const detailUserId = params.get('user');

  // Kết quả PATCH gộp vào hàng đang hiển thị (không tải lại cả trang).
  const [patches, setPatches] = useState<Record<string, UserPatchResult>>({});
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [banSaved, setBanSaved] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [bulkResult, setBulkResult] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  // Đổi trang hoặc bộ lọc: bỏ chọn và bỏ bản vá cũ (dữ liệu mới đã có thay đổi).
  const queryKey = JSON.stringify(query);
  useEffect(() => {
    setSelectedIds(new Set());
    setPatches({});
    setBulkResult(null);
  }, [queryKey]);

  useEffect(() => {
    if (!banSaved || state.status !== 'success') return;
    const { total, totalPages } = state.data.pagination;
    const page = total === 0 ? 1 : Math.min(query.page, totalPages);
    if (page !== query.page) {
      setQuery({ page });
      return;
    }
    setBanSaved(false);
  }, [banSaved, query.page, setQuery, state]);

  const users = state.status === 'success' ? state.data.items.map((user) => ({ ...user, ...patches[user.id] })) : [];

  const toggleOne = useCallback((id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleAll = () => {
    setSelectedIds((current) => (users.every((user) => current.has(user.id)) ? new Set() : new Set(users.map((user) => user.id))));
  };

  const openDetail = (id: string) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.set('user', id);
      return next;
    });
  };

  const closeDetail = useCallback(() => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete('user');
      return next;
    });
  }, [setParams]);

  const closeDialog = () => {
    setPending(null);
    setActionError(null);
  };

  /** BR-F12-18: khóa lần lượt từng người, bỏ qua chính mình, báo lại số đã khóa / bỏ qua / lỗi. */
  const runBulkTempBan = async (targets: AdminUser[]) => {
    let done = 0;
    let failed = 0;
    const skipped = targets.filter((target) => target.id === me?.id).length;
    for (const target of targets) {
      if (target.id === me?.id) continue;
      try {
        const result = await adminUsersApi.updateUserStatus(target.id, 'BANNED', TEMP_BAN_DAYS);
        setPatches((current) => ({ ...current, [target.id]: result }));
        done += 1;
      } catch {
        failed += 1;
      }
    }
    const parts = [`Đã tạm khóa ${done} tài khoản`];
    if (skipped) parts.push(`bỏ qua ${skipped} (tài khoản của bạn)`);
    if (failed) parts.push(`${failed} lỗi, thử lại sau`);
    setBulkResult(`${parts.join(', ')}.`);
    setSelectedIds(new Set());
  };

  const confirmAction = async () => {
    if (!pending) return;
    setIsBusy(true);
    setActionError(null);
    try {
      if (pending.kind === 'bulkTempBan') {
        await runBulkTempBan(pending.users);
      } else {
        const { kind, user } = pending;
        const result =
          kind === 'tempBan'
            ? await adminUsersApi.updateUserStatus(user.id, 'BANNED', TEMP_BAN_DAYS)
            : kind === 'status'
              ? await adminUsersApi.updateUserStatus(user.id, user.status === 'BANNED' ? 'ACTIVE' : 'BANNED')
              : await adminUsersApi.updateUserRole(user.id, user.role === 'ADMIN' ? 'USER' : 'ADMIN');
        if (kind === 'status' && user.status === 'ACTIVE') {
          setPatches(({ [user.id]: _previous, ...otherPatches }) => otherPatches);
          setBanSaved(true);
          retry();
        } else {
          setPatches((current) => ({ ...current, [user.id]: result }));
        }
      }
      setPending(null);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsBusy(false);
    }
  };

  /** BR-F12-17: xuất mọi người khớp bộ lọc hiện tại, đọc lần lượt từng trang 50 người. */
  const exportCsv = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      const all: AdminUser[] = [];
      for (let page = 1; ; page += 1) {
        const pageQuery: UserListQuery = { ...query, page, limit: 50 };
        const result = await adminUsersApi.listUsers(pageQuery);
        all.push(...result.items);
        if (page >= result.pagination.totalPages) break;
      }
      const url = URL.createObjectURL(new Blob([usersToCsv(all)], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `nguoi-dung-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      setExportError(getErrorMessage(error));
    } finally {
      setIsExporting(false);
    }
  };

  const dialog = pending && describeAction(pending);

  return (
    <div className={styles.page}>
      <DirectoryHeader
        total={state.status === 'success' ? state.data.pagination.total : null}
        onExport={() => void exportCsv()}
        isExporting={isExporting}
        exportError={exportError}
      />
      <DirectoryStatsGrid stats={statsState.status === 'success' ? statsState.data : null} />
      <UserFilters query={query} onChange={setQuery} />
      <BulkActionBar
        count={selectedIds.size}
        result={bulkResult}
        onClear={() => setSelectedIds(new Set())}
        onTempBan={() => {
          setBulkResult(null);
          setPending({ kind: 'bulkTempBan', users: users.filter((user) => selectedIds.has(user.id)) });
        }}
      />

      <section className={styles.tableCard}>
        {state.status === 'loading' && <TableSkeleton />}
        {state.status === 'error' && (
          <ErrorState
            title={banSaved ? 'Tài khoản đã được khóa. Không tải lại được danh sách người dùng.' : 'Không tải được danh sách người dùng'}
            message={state.message}
            onRetry={retry}
          />
        )}
        {state.status === 'success' &&
          (users.length === 0 ? (
            <div className={styles.empty}>
              <p className={styles.emptyTitle}>Không tìm thấy người dùng phù hợp</p>
              <p className={styles.muted}>Thử đổi từ khóa tìm kiếm hoặc bỏ bớt bộ lọc.</p>
            </div>
          ) : (
            <>
              <div className={styles.tableScroll}>
                <UserTable
                  users={users}
                  selectedIds={selectedIds}
                  onToggle={toggleOne}
                  onToggleAll={toggleAll}
                  onOpen={openDetail}
                  renderActions={(user) => (
                    <UserRowActions
                      user={user}
                      isSelf={user.id === me?.id}
                      onView={() => openDetail(user.id)}
                      onToggleStatus={() => setPending({ kind: 'status', user })}
                      onToggleRole={() => setPending({ kind: 'role', user })}
                      onTempBan={() => setPending({ kind: 'tempBan', user })}
                    />
                  )}
                />
              </div>
              <Pagination
                pagination={state.data.pagination}
                onPage={(page) => setQuery({ page })}
                onLimit={(limit) => setQuery({ limit })}
              />
            </>
          ))}
      </section>

      {detailUserId && <UserDrawer key={detailUserId} userId={detailUserId} onClose={closeDetail} />}

      {dialog && (
        <ConfirmDialog
          title={dialog.title}
          message={dialog.message}
          confirmLabel={dialog.confirmLabel}
          isBusy={isBusy}
          error={actionError}
          onConfirm={() => void confirmAction()}
          onCancel={closeDialog}
        />
      )}
    </div>
  );
}
