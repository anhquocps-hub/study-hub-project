import { useState } from 'react';
import { useNavigate } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { notifyRoomsChanged } from '../../../shared/lib/rooms-events';
import { Avatar, Button, ConfirmDialog, ErrorState, Modal, Skeleton, toast } from '../../../shared/ui';
import { ReportDialog } from '../../reports';
import { spaceApi } from '../api';
import { ROLE_LABELS, type ChatRoom } from '../model/chat-schemas';
import { canManage, channelNameSchema, type SpaceChannel, type SpaceMember } from '../model/space-schemas';
import { InviteMembersDialog } from './InviteMembersDialog';
import { useGroupRoleChanged } from '../hooks/useGroupRoleChanged';
import styles from './SpaceSettings.module.css';

type Panel = 'members' | 'invite' | 'channels' | 'leave' | 'close' | 'report' | null;

interface SpaceSettingsProps {
  room: ChatRoom;
  /** Tải lại phòng sau khi đổi kênh hoặc đóng nhóm. */
  onChanged: () => void;
  /** Quyền chủ vừa đổi người (F15): tải lại phòng ngầm để hộp Thành viên không bị đóng. */
  onRolesChanged?: () => void;
}

/** Menu bánh răng của Space (F08): thành viên, mời thành viên, quản lý kênh, rời / đóng nhóm. */
export function SpaceSettings({ room, onChanged, onRolesChanged }: SpaceSettingsProps) {
  const navigate = useNavigate();
  const [panel, setPanel] = useState<Panel>(null);
  const [confirm, setConfirm] = useState<{ busy: boolean; error: string | null }>({ busy: false, error: null });
  const role = room.viewerRole;
  const isOpen = room.canPost;

  const runConfirm = async (action: () => Promise<void>, after: () => void) => {
    setConfirm({ busy: true, error: null });
    try {
      await action();
      setConfirm({ busy: false, error: null });
      setPanel(null);
      after();
    } catch (error) {
      setConfirm({ busy: false, error: getErrorMessage(error) });
    }
  };

  return (
    <>
      <div className={styles.menu} role="menu" aria-label="Cài đặt nhóm">
        <button type="button" role="menuitem" onClick={() => setPanel('members')}>
          Thành viên ({room.memberCount})
        </button>
        {(role === 'OWNER' || role === 'MODERATOR') && isOpen && (
          <button type="button" role="menuitem" onClick={() => setPanel('invite')}>
            Mời thành viên
          </button>
        )}
        {(role === 'OWNER' || role === 'MODERATOR') && isOpen && (
          <button type="button" role="menuitem" onClick={() => setPanel('channels')}>
            Quản lý kênh
          </button>
        )}
        {role === 'OWNER' && isOpen && (
          <button type="button" role="menuitem" className={styles.danger} onClick={() => setPanel('close')}>
            Đóng nhóm
          </button>
        )}
        {role !== 'OWNER' && (
          <button type="button" role="menuitem" onClick={() => setPanel('report')}>
            Báo cáo nhóm
          </button>
        )}
        {role !== 'OWNER' && (
          <button type="button" role="menuitem" className={styles.danger} onClick={() => setPanel('leave')}>
            Rời nhóm
          </button>
        )}
      </div>

      {panel === 'members' && <MembersModal room={room} onRolesChanged={onRolesChanged} onClose={() => setPanel(null)} />}
      {panel === 'invite' && <InviteMembersDialog room={room} onClose={() => setPanel(null)} />}
      {panel === 'report' && <ReportDialog target={{ type: 'SPACE', id: room.id, name: room.name }} onClose={() => setPanel(null)} />}
      {panel === 'channels' && (
        <ChannelsModal
          room={room}
          onClose={() => {
            setPanel(null);
            onChanged();
          }}
        />
      )}
      {panel === 'leave' && (
        <ConfirmDialog
          title="Rời nhóm?"
          message="Bạn sẽ không xem được tin nhắn của nhóm nữa. Muốn quay lại thì cần trưởng nhóm mời lại hoặc gửi link mời."
          confirmLabel="Rời nhóm"
          isBusy={confirm.busy}
          error={confirm.error}
          onCancel={() => setPanel(null)}
          onConfirm={() =>
            void runConfirm(
              () => spaceApi.leaveSpace(room.id),
              () => {
                notifyRoomsChanged();
                navigate('/', { replace: true });
              },
            )
          }
        />
      )}
      {panel === 'close' && (
        <ConfirmDialog
          title="Đóng nhóm?"
          message="Mọi người chỉ còn xem được tin nhắn, bài tuyển của nhóm cũng ngừng nhận người. Không mở lại được."
          confirmLabel="Đóng nhóm"
          isBusy={confirm.busy}
          error={confirm.error}
          onCancel={() => setPanel(null)}
          onConfirm={() => void runConfirm(() => spaceApi.closeSpace(room.id), onChanged)}
        />
      )}
    </>
  );
}

type MemberAction = { kind: 'kick' | 'ban' | 'transfer'; member: SpaceMember; busy: boolean; error: string | null };

const RECRUITMENT_REASON = 'Nhóm tạo từ bài tuyển chưa chuyển quyền chủ được, vì số chỗ tuyển tính theo chủ bài.';

/** Chữ trong hộp xác nhận của từng thao tác. */
function confirmText(kind: MemberAction['kind'], name: string, spaceName: string) {
  if (kind === 'kick')
    return { title: `Mời ${name} ra khỏi nhóm?`, message: 'Người này mất quyền xem tin nhắn ngay. Họ vẫn có thể xin vào lại.', label: 'Mời ra' };
  if (kind === 'ban')
    return { title: `Chặn ${name}?`, message: 'Người này mất quyền xem tin nhắn ngay và không xin vào lại được.', label: 'Chặn' };
  return {
    title: `Chuyển quyền chủ ${spaceName} cho ${name}?`,
    message: 'Có hiệu lực ngay. Bạn sẽ thành Điều hành viên và có thể rời nhóm sau đó.',
    label: 'Chuyển quyền',
  };
}

interface MembersModalProps {
  room: ChatRoom;
  onRolesChanged?: () => void;
  onClose: () => void;
}

function MembersModal({ room, onRolesChanged, onClose }: MembersModalProps) {
  const [reload, setReload] = useState(0);
  const { state, retry, refresh } = useAsyncData(`space-members:${room.id}:${reload}`, (signal) => spaceApi.listMembers(room.id, signal));
  const [action, setAction] = useState<MemberAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const actor = room.viewerRole;
  const isOpen = room.canPost;
  const fromRecruitment = room.origin === 'RECRUITMENT';
  useGroupRoleChanged('SPACE', room.id, refresh);

  const setRole = async (member: SpaceMember, role: 'MODERATOR' | 'MEMBER') => {
    setBusyId(member.id);
    setError(null);
    try {
      await spaceApi.changeRole(room.id, member.id, role);
      setReload((n) => n + 1);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const confirmAction = async () => {
    if (!action) return;
    setAction({ ...action, busy: true, error: null });
    try {
      if (action.kind === 'kick') await spaceApi.kickMember(room.id, action.member.id);
      else if (action.kind === 'ban') await spaceApi.banMember(room.id, action.member.id);
      else {
        await spaceApi.transferOwnership(room.id, action.member.id);
        toast.success(`Đã chuyển quyền chủ cho ${action.member.fullName}.`);
        onRolesChanged?.();
      }
      setAction(null);
      setReload((n) => n + 1);
    } catch (err) {
      setAction({ ...action, busy: false, error: getErrorMessage(err) });
    }
  };

  const text = action && confirmText(action.kind, action.member.fullName, room.name);

  return (
    <Modal title="Thành viên nhóm" onClose={onClose} isBusy={busyId !== null}>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {state.status === 'loading' && <Skeleton height="120px" />}
      {state.status === 'error' && <ErrorState title="Không tải được thành viên" message={state.message} onRetry={retry} />}
      {state.status === 'success' && (
        <ul className={styles.list} aria-label="Danh sách thành viên">
          {state.data.map((member) => {
            const manageable = isOpen && canManage(actor, member.role);
            return (
              <li key={member.id} className={styles.row}>
                <Avatar name={member.fullName} src={member.avatarUrl} />
                <span className={styles.name}>
                  {member.fullName}
                  <span className={styles.role}>{ROLE_LABELS[member.role]}</span>
                </span>
                {manageable && (
                  <span className={styles.actions}>
                    {actor === 'OWNER' && (
                      <Button
                        variant="ghost"
                        disabled={busyId !== null}
                        isLoading={busyId === member.id}
                        onClick={() => void setRole(member, member.role === 'MODERATOR' ? 'MEMBER' : 'MODERATOR')}
                      >
                        {member.role === 'MODERATOR' ? 'Bỏ điều hành' : 'Cho làm điều hành'}
                      </Button>
                    )}
                    {actor === 'OWNER' && (
                      // title đặt ở <span>: nút bị khóa không nhận sự kiện rê chuột ở mọi trình duyệt.
                      <span title={fromRecruitment ? RECRUITMENT_REASON : undefined}>
                        <Button
                          variant="ghost"
                          disabled={fromRecruitment || busyId !== null}
                          aria-describedby={fromRecruitment ? 'transfer-reason' : undefined}
                          onClick={() => setAction({ kind: 'transfer', member, busy: false, error: null })}
                        >
                          Chuyển quyền chủ
                        </Button>
                      </span>
                    )}
                    <Button variant="ghost" onClick={() => setAction({ kind: 'kick', member, busy: false, error: null })}>
                      Mời ra
                    </Button>
                    {actor === 'OWNER' && (
                      <Button variant="danger" onClick={() => setAction({ kind: 'ban', member, busy: false, error: null })}>
                        Chặn
                      </Button>
                    )}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {/* Màn cảm ứng không rê chuột được: ghi luôn lý do dưới danh sách. */}
      {actor === 'OWNER' && isOpen && fromRecruitment && room.memberCount > 1 && (
        <p id="transfer-reason" className={`${styles.hint} ${styles.reason}`}>
          {RECRUITMENT_REASON}
        </p>
      )}
      {action && text && (
        <ConfirmDialog
          title={text.title}
          message={text.message}
          confirmLabel={text.label}
          isBusy={action.busy}
          error={action.error}
          onCancel={() => setAction(null)}
          onConfirm={() => void confirmAction()}
        />
      )}
    </Modal>
  );
}

function ChannelsModal({ room, onClose }: { room: ChatRoom; onClose: () => void }) {
  const [reload, setReload] = useState(0);
  const { state, retry } = useAsyncData(`space-channels:${room.id}:${reload}`, (signal) => spaceApi.listChannels(room.id, signal));
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState<{ channel: SpaceChannel; busy: boolean; error: string | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      setReload((n) => n + 1);
      return true;
    } catch (err) {
      setError(getErrorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const create = async () => {
    const parsed = channelNameSchema.safeParse(name);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    if (await run(() => spaceApi.createChannel(room.id, parsed.data))) setName('');
  };

  const rename = async () => {
    if (!editing) return;
    const parsed = channelNameSchema.safeParse(editing.name);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    if (await run(() => spaceApi.renameChannel(editing.id, parsed.data))) setEditing(null);
  };

  const remove = async () => {
    if (!deleting) return;
    setDeleting({ ...deleting, busy: true, error: null });
    try {
      await spaceApi.deleteChannel(deleting.channel.id);
      setDeleting(null);
      setReload((n) => n + 1);
    } catch (err) {
      setDeleting({ ...deleting, busy: false, error: getErrorMessage(err) });
    }
  };

  return (
    <Modal title="Quản lý kênh" onClose={onClose} isBusy={busy}>
      <form
        className={styles.createRow}
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <input
          className={styles.input}
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="ten-kenh-moi"
          aria-label="Tên kênh mới"
          maxLength={32}
        />
        <Button type="submit" isLoading={busy && !editing}>
          Tạo kênh
        </Button>
      </form>
      <p className={styles.hint}>2–32 ký tự: chữ thường không dấu, số, dấu gạch ngang.</p>
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
      {state.status === 'loading' && <Skeleton height="80px" />}
      {state.status === 'error' && <ErrorState title="Không tải được kênh" message={state.message} onRetry={retry} />}
      {state.status === 'success' && (
        <ul className={styles.list} aria-label="Danh sách kênh">
          {state.data.map((channel) => (
            <li key={channel.id} className={styles.row}>
              {editing?.id === channel.id ? (
                <form
                  className={styles.createRow}
                  onSubmit={(event) => {
                    event.preventDefault();
                    void rename();
                  }}
                >
                  <input
                    className={styles.input}
                    value={editing.name}
                    onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                    aria-label={`Tên mới cho #${channel.name}`}
                    maxLength={32}
                    autoFocus
                  />
                  <Button type="submit" isLoading={busy}>
                    Lưu
                  </Button>
                  <Button variant="ghost" onClick={() => setEditing(null)}>
                    Hủy
                  </Button>
                </form>
              ) : (
                <>
                  <span className={styles.name}>
                    #{channel.name}
                    {channel.isDefault && <span className={styles.role}>Mặc định</span>}
                  </span>
                  <span className={styles.actions}>
                    <Button variant="ghost" onClick={() => setEditing({ id: channel.id, name: channel.name })}>
                      Đổi tên
                    </Button>
                    {!channel.isDefault && (
                      <Button variant="danger" onClick={() => setDeleting({ channel, busy: false, error: null })}>
                        Xóa
                      </Button>
                    )}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <ConfirmDialog
          title={`Xóa kênh #${deleting.channel.name}?`}
          message="Toàn bộ tin nhắn trong kênh sẽ bị xóa. Thao tác không thể hoàn tác."
          confirmLabel="Xóa kênh"
          isBusy={deleting.busy}
          error={deleting.error}
          onCancel={() => setDeleting(null)}
          onConfirm={() => void remove()}
        />
      )}
    </Modal>
  );
}
