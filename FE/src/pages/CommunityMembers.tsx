import { MoreHorizontal, Search, ShieldCheck, Crown } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useAuth } from '../features/auth';
import { useGroupRoleChanged } from '../features/chat';
import { VerifiedBadge } from '../features/school-verification';
import {
  communitiesApi,
  communityPermissions as perms,
  ROLE_LABELS,
  type Community,
  type MemberPage,
  type MemberRow,
} from '../features/communities';
import { ApiError, GENERIC_ERROR } from '../services/http-client';
import {
  Avatar,
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  Skeleton,
  toast,
} from '../shared/ui';
import styles from './CommunityMembers.module.css';

const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : GENERIC_ERROR);
const joinedLabel = (iso: string) => new Date(iso).toLocaleDateString('vi-VN');

/** Một danh sách thành viên (ACTIVE), yêu cầu (PENDING) hoặc người bị chặn (BANNED), có tìm theo tên và tải thêm. */
function useMemberList(communityId: string, status: MemberRow['status'], q: string, enabled: boolean) {
  const [items, setItems] = useState<MemberRow[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setPhase('loading');
    communitiesApi
      .listMembers(communityId, { status, q }, controller.signal)
      .then((page) => {
        setItems(page.items);
        setCursor(page.nextCursor);
        setPhase('ready');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(messageOf(err));
        setPhase('error');
      });
    return () => controller.abort();
  }, [communityId, status, q, enabled, reload]);

  const loadMore = async () => {
    if (!cursor) return;
    setLoadingMore(true);
    try {
      const page = await communitiesApi.listMembers(communityId, { status, q, cursor });
      setItems((list) => [...list, ...page.items]);
      setCursor(page.nextCursor);
    } catch (err) {
      toast.error(messageOf(err));
    } finally {
      setLoadingMore(false);
    }
  };

  /** Tải lại ngầm (vai trò vừa đổi ở nơi khác), giữ đủ số dòng đang hiện. */
  const refresh = async () => {
    const rows: MemberRow[] = [];
    let next: string | null = null;
    try {
      do {
        const page: MemberPage = await communitiesApi.listMembers(communityId, { status, q, cursor: next });
        rows.push(...page.items);
        next = page.nextCursor;
      } while (next && rows.length < items.length);
    } catch {
      return; // giữ danh sách đang có
    }
    setItems(rows);
    setCursor(next);
  };

  return { items, setItems, hasMore: cursor !== null, phase, error, retry: () => setReload((n) => n + 1), refresh, loadMore, loadingMore };
}

function RoleBadge({ role }: { role: MemberRow['role'] }) {
  if (role === 'MEMBER') return null;
  const Icon = role === 'OWNER' ? Crown : ShieldCheck;
  return (
    <span className={role === 'OWNER' ? `${styles.role} ${styles.roleOwner}` : styles.role}>
      <Icon size={12} aria-hidden="true" />
      {ROLE_LABELS[role]}
    </span>
  );
}

function ListSkeleton() {
  return (
    <div role="status" aria-label="Đang tải danh sách" className={styles.list}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} height="56px" />
      ))}
    </div>
  );
}

interface Props {
  community: Community;
  onChange: (community: Community) => void;
}

/** Tab "Thành viên": yêu cầu đang chờ (chủ / điều hành viên), danh sách thành viên với thao tác theo vai trò, người bị chặn (chủ). */
export function CommunityMembers({ community, onChange }: Props) {
  const { user } = useAuth();
  const myRole = community.myRole;
  const canApprove = perms.canApprove(myRole);
  const canBan = perms.canBan(myRole);
  const [query, setQuery] = useState('');
  const [q, setQ] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [kickTarget, setKickTarget] = useState<MemberRow | null>(null);
  const [kickError, setKickError] = useState<string | null>(null);
  const [banTarget, setBanTarget] = useState<MemberRow | null>(null);
  const [banError, setBanError] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState<MemberRow | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQ(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const pending = useMemberList(community.id, 'PENDING', '', canApprove);
  const members = useMemberList(community.id, 'ACTIVE', q, true);
  const banned = useMemberList(community.id, 'BANNED', '', canBan);

  useGroupRoleChanged('COMMUNITY', community.id, () => void members.refresh());

  /** Người khác đã xử lý trước (404): bỏ dòng đó, báo nhẹ. */
  const handleGone = (err: unknown, row: MemberRow, list: typeof pending) => {
    if (err instanceof ApiError && err.status === 404) {
      list.setItems((items) => items.filter((m) => m.id !== row.id));
      toast.info(`${row.fullName} đã được người khác xử lý.`);
      return true;
    }
    return false;
  };

  const approve = async (row: MemberRow) => {
    setBusyId(row.id);
    try {
      await communitiesApi.approveMember(community.id, row.id);
      pending.setItems((items) => items.filter((m) => m.id !== row.id));
      members.setItems((items) => [{ ...row, status: 'ACTIVE', joinedAt: new Date().toISOString() }, ...items]);
      onChange({ ...community, pendingCount: Math.max(0, community.pendingCount - 1), memberCount: community.memberCount + 1 });
      toast.success(`Đã duyệt ${row.fullName} vào cộng đồng.`);
    } catch (err) {
      if (handleGone(err, row, pending)) onChange({ ...community, pendingCount: Math.max(0, community.pendingCount - 1) });
      else toast.error(messageOf(err));
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (row: MemberRow) => {
    setBusyId(row.id);
    try {
      await communitiesApi.removeMember(community.id, row.id);
      pending.setItems((items) => items.filter((m) => m.id !== row.id));
      onChange({ ...community, pendingCount: Math.max(0, community.pendingCount - 1) });
      toast.success(`Đã từ chối yêu cầu của ${row.fullName}.`);
    } catch (err) {
      if (handleGone(err, row, pending)) onChange({ ...community, pendingCount: Math.max(0, community.pendingCount - 1) });
      else toast.error(messageOf(err));
    } finally {
      setBusyId(null);
    }
  };

  const changeRole = async (row: MemberRow, role: 'MODERATOR' | 'MEMBER') => {
    setBusyId(row.id);
    try {
      await communitiesApi.changeMemberRole(community.id, row.id, role);
      members.setItems((items) => items.map((m) => (m.id === row.id ? { ...m, role } : m)));
      toast.success(role === 'MODERATOR' ? `${row.fullName} giờ là điều hành viên.` : `Đã gỡ quyền điều hành của ${row.fullName}.`);
    } catch (err) {
      if (!handleGone(err, row, members)) toast.error(messageOf(err));
    } finally {
      setBusyId(null);
    }
  };

  const kick = async () => {
    if (!kickTarget) return;
    setBusyId(kickTarget.id);
    setKickError(null);
    try {
      await communitiesApi.removeMember(community.id, kickTarget.id);
      members.setItems((items) => items.filter((m) => m.id !== kickTarget.id));
      onChange({ ...community, memberCount: Math.max(0, community.memberCount - 1) });
      toast.success(`Đã mời ${kickTarget.fullName} ra khỏi cộng đồng.`);
      setKickTarget(null);
    } catch (err) {
      if (handleGone(err, kickTarget, members)) setKickTarget(null);
      else setKickError(messageOf(err));
    } finally {
      setBusyId(null);
    }
  };

  /** Chặn người đang là thành viên hoặc đang chờ duyệt: bỏ khỏi danh sách cũ, đưa vào "Đã chặn". */
  const ban = async () => {
    if (!banTarget) return;
    const row = banTarget;
    const list = row.status === 'PENDING' ? pending : members;
    setBusyId(row.id);
    setBanError(null);
    try {
      await communitiesApi.banMember(community.id, row.id);
      list.setItems((items) => items.filter((m) => m.id !== row.id));
      banned.setItems((items) => [{ ...row, role: 'MEMBER', status: 'BANNED' }, ...items]);
      onChange(
        row.status === 'PENDING'
          ? { ...community, pendingCount: Math.max(0, community.pendingCount - 1) }
          : { ...community, memberCount: Math.max(0, community.memberCount - 1) },
      );
      toast.success(`Đã chặn ${row.fullName} khỏi cộng đồng.`);
      setBanTarget(null);
    } catch (err) {
      if (handleGone(err, row, list)) setBanTarget(null);
      else setBanError(messageOf(err));
    } finally {
      setBusyId(null);
    }
  };

  /** F15: người này thành chủ, mình thành điều hành viên. Cập nhật theo vai trò BE trả về. */
  const transfer = async () => {
    if (!transferTarget) return;
    setBusyId(transferTarget.id);
    setTransferError(null);
    try {
      const changes = (await communitiesApi.transferOwnership(community.id, transferTarget.id)).members;
      const roleOf = (id: string | undefined) => changes.find((c) => c.id === id)?.role;
      members.setItems((items) => items.map((m) => ({ ...m, role: roleOf(m.id) ?? m.role })));
      onChange({ ...community, myRole: roleOf(user?.id) ?? community.myRole });
      toast.success(`Đã chuyển quyền chủ cho ${transferTarget.fullName}.`);
      setTransferTarget(null);
    } catch (err) {
      setTransferError(messageOf(err));
    } finally {
      setBusyId(null);
    }
  };

  const unban = async (row: MemberRow) => {
    setBusyId(row.id);
    try {
      await communitiesApi.unbanMember(community.id, row.id);
      banned.setItems((items) => items.filter((m) => m.id !== row.id));
      toast.success(`Đã bỏ chặn ${row.fullName}. Người này có thể xin tham gia lại.`);
    } catch (err) {
      if (!handleGone(err, row, banned)) toast.error(messageOf(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={styles.page}>
      {canApprove && (
        <section className={styles.section} aria-labelledby="pending-title">
          <h2 id="pending-title" className={styles.heading}>
            Yêu cầu tham gia
            {pending.phase === 'ready' && pending.items.length > 0 && (
              <span className={styles.count}>{pending.items.length}</span>
            )}
          </h2>
          {pending.phase === 'loading' && <ListSkeleton />}
          {pending.phase === 'error' && (
            <ErrorState title="Không tải được yêu cầu" message={pending.error} onRetry={pending.retry} />
          )}
          {pending.phase === 'ready' &&
            (pending.items.length === 0 ? (
              <p className={styles.empty}>
                {community.visibility === 'PRIVATE'
                  ? 'Chưa có ai xin tham gia. Người mới cần bạn duyệt mới vào được.'
                  : 'Không có yêu cầu nào đang chờ.'}
              </p>
            ) : (
              <ul className={styles.list}>
                {pending.items.map((row) => (
                  <li key={row.id} className={styles.row}>
                    <Avatar name={row.fullName} src={row.avatarUrl} decorative />
                    <div className={styles.who}>
                      <Link to={`/users/${row.id}`} className={styles.name}>
                        {row.fullName}
                      </Link>
                      <span className={styles.meta}>Gửi yêu cầu {joinedLabel(row.joinedAt)}</span>
                    </div>
                    <div className={styles.actions}>
                      {canBan && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className={styles.more}
                              aria-label={`Tùy chọn cho yêu cầu của ${row.fullName}`}
                              disabled={busyId === row.id}
                            >
                              <MoreHorizontal size={18} aria-hidden="true" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem variant="destructive" onSelect={() => setBanTarget(row)}>
                              Chặn khỏi cộng đồng
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => void reject(row)}
                        disabled={busyId === row.id}
                        aria-label={`Từ chối ${row.fullName}`}
                      >
                        Từ chối
                      </Button>
                      <Button
                        type="button"
                        onClick={() => void approve(row)}
                        isLoading={busyId === row.id}
                        loadingText="Đang duyệt…"
                        aria-label={`Duyệt ${row.fullName}`}
                      >
                        Duyệt
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            ))}
          {pending.hasMore && (
            <Button type="button" variant="ghost" onClick={() => void pending.loadMore()} isLoading={pending.loadingMore}>
              Xem thêm yêu cầu
            </Button>
          )}
        </section>
      )}

      <section className={styles.section} aria-labelledby="members-title">
        <div className={styles.sectionHead}>
          <h2 id="members-title" className={styles.heading}>
            Thành viên
            <span className={styles.count}>{community.memberCount.toLocaleString('vi-VN')}</span>
          </h2>
          <label className={styles.search}>
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Tìm theo tên"
              aria-label="Tìm thành viên theo tên"
            />
          </label>
        </div>

        {members.phase === 'loading' && <ListSkeleton />}
        {members.phase === 'error' && (
          <ErrorState title="Không tải được danh sách thành viên" message={members.error} onRetry={members.retry} />
        )}
        {members.phase === 'ready' &&
          (members.items.length === 0 ? (
            <EmptyState
              bare
              headingLevel="h3"
              title={q ? 'Không có thành viên nào khớp' : 'Chưa có thành viên'}
              message={q ? `Không tìm thấy ai tên “${q}”. Thử tên khác.` : undefined}
            />
          ) : (
            <ul className={styles.list}>
              {members.items.map((row) => {
                const isMe = row.id === user?.id;
                const canRole = perms.canChangeRole(myRole) && row.role !== 'OWNER' && !isMe;
                const canKick = perms.canApprove(myRole) && perms.canManage(myRole, row.role) && !isMe;
                const canBanRow = canBan && row.role !== 'OWNER' && !isMe;
                return (
                  <li key={row.id} className={styles.row}>
                    <Avatar name={row.fullName} src={row.avatarUrl} decorative />
                    <div className={styles.who}>
                      <span className={styles.nameLine}>
                        <Link to={isMe ? '/profile/me' : `/users/${row.id}`} className={styles.name}>
                          {row.fullName}
                        </Link>
                        {row.schoolVerified && <VerifiedBadge compact />}
                        {isMe && <span className={styles.meta}>(bạn)</span>}
                        <RoleBadge role={row.role} />
                      </span>
                      <span className={styles.meta}>Tham gia {joinedLabel(row.joinedAt)}</span>
                    </div>
                    {(canRole || canKick || canBanRow) && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className={styles.more}
                            aria-label={`Tùy chọn cho ${row.fullName}`}
                            disabled={busyId === row.id}
                          >
                            <MoreHorizontal size={18} aria-hidden="true" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          {canRole && row.role === 'MEMBER' && (
                            <DropdownMenuItem onSelect={() => void changeRole(row, 'MODERATOR')}>
                              Đặt làm điều hành viên
                            </DropdownMenuItem>
                          )}
                          {canRole && row.role === 'MODERATOR' && (
                            <DropdownMenuItem onSelect={() => void changeRole(row, 'MEMBER')}>Gỡ quyền điều hành</DropdownMenuItem>
                          )}
                          {perms.canTransfer(myRole) && (
                            <DropdownMenuItem onSelect={() => setTransferTarget(row)}>Chuyển quyền chủ</DropdownMenuItem>
                          )}
                          {canKick && (
                            <DropdownMenuItem variant="destructive" onSelect={() => setKickTarget(row)}>
                              Mời ra khỏi cộng đồng
                            </DropdownMenuItem>
                          )}
                          {canBanRow && (
                            <DropdownMenuItem variant="destructive" onSelect={() => setBanTarget(row)}>
                              Chặn khỏi cộng đồng
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </li>
                );
              })}
            </ul>
          ))}
        {members.hasMore && (
          <Button type="button" variant="ghost" onClick={() => void members.loadMore()} isLoading={members.loadingMore}>
            Xem thêm thành viên
          </Button>
        )}
      </section>

      {canBan && (
        <section className={styles.section} aria-labelledby="banned-title">
          <h2 id="banned-title" className={styles.heading}>
            Đã chặn
            {banned.phase === 'ready' && banned.items.length > 0 && <span className={styles.count}>{banned.items.length}</span>}
          </h2>
          {banned.phase === 'loading' && <ListSkeleton />}
          {banned.phase === 'error' && (
            <ErrorState title="Không tải được danh sách đã chặn" message={banned.error} onRetry={banned.retry} />
          )}
          {banned.phase === 'ready' &&
            (banned.items.length === 0 ? (
              <p className={styles.empty}>Bạn chưa chặn ai. Người bị chặn không xem được nội dung và không xin tham gia lại được.</p>
            ) : (
              <ul className={styles.list}>
                {banned.items.map((row) => (
                  <li key={row.id} className={styles.row}>
                    <Avatar name={row.fullName} src={row.avatarUrl} decorative />
                    <div className={styles.who}>
                      <Link to={`/users/${row.id}`} className={styles.name}>
                        {row.fullName}
                      </Link>
                    </div>
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => void unban(row)}
                      isLoading={busyId === row.id}
                      loadingText="Đang bỏ chặn…"
                      aria-label={`Bỏ chặn ${row.fullName}`}
                    >
                      Bỏ chặn
                    </Button>
                  </li>
                ))}
              </ul>
            ))}
          {banned.hasMore && (
            <Button type="button" variant="ghost" onClick={() => void banned.loadMore()} isLoading={banned.loadingMore}>
              Xem thêm
            </Button>
          )}
        </section>
      )}

      {banTarget && (
        <ConfirmDialog
          title={`Chặn ${banTarget.fullName} khỏi cộng đồng?`}
          message="Người này sẽ bị đưa ra khỏi cộng đồng, không xem được bài viết, chat và không xin tham gia lại được. Bạn có thể bỏ chặn sau ở mục Đã chặn."
          confirmLabel="Chặn"
          isBusy={busyId === banTarget.id}
          error={banError}
          onConfirm={() => void ban()}
          onCancel={() => {
            setBanTarget(null);
            setBanError(null);
          }}
        />
      )}

      {transferTarget && (
        <ConfirmDialog
          title={`Chuyển quyền chủ ${community.name} cho ${transferTarget.fullName}?`}
          message="Có hiệu lực ngay. Bạn sẽ thành Điều hành viên và có thể rời nhóm sau đó."
          confirmLabel="Chuyển quyền"
          isBusy={busyId === transferTarget.id}
          error={transferError}
          onConfirm={() => void transfer()}
          onCancel={() => {
            setTransferTarget(null);
            setTransferError(null);
          }}
        />
      )}

      {kickTarget && (
        <ConfirmDialog
          title={`Mời ${kickTarget.fullName} ra khỏi cộng đồng?`}
          message={
            community.visibility === 'PRIVATE'
              ? 'Người này sẽ không xem được bài viết và chat nữa. Muốn quay lại họ phải gửi yêu cầu mới.'
              : 'Người này sẽ rời khỏi cộng đồng. Họ vẫn có thể tự tham gia lại.'
          }
          confirmLabel="Mời ra"
          isBusy={busyId === kickTarget.id}
          error={kickError}
          onConfirm={() => void kick()}
          onCancel={() => {
            setKickTarget(null);
            setKickError(null);
          }}
        />
      )}
    </div>
  );
}
