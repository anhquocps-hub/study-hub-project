import { MessageCircle, UserCheck, UserPlus } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { getErrorMessage } from '../../../services/http-client';
import {
  Button,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  Skeleton,
  toast,
} from '../../../shared/ui';
import * as friendsApi from '../api/friends-api';
import { notifyFriendsChanged, useFriendship } from '../hooks/useFriends';
import type { Friendship } from '../model/friend-schemas';
import styles from './Friends.module.css';

interface FriendActionsProps {
  user: { id: string; fullName: string };
}

/** Nút kết bạn trên hồ sơ người khác; đã là bạn thì nút chính là "Nhắn tin". */
export function FriendActions({ user }: FriendActionsProps) {
  const navigate = useNavigate();
  const { state } = useFriendship(user.id);
  const [override, setOverride] = useState<Friendship | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  // Mở hộp thoại sau khi menu đóng xong và focus đã về nút "Bạn bè" (để đóng hộp thoại thì focus quay lại đúng chỗ)
  const pendingConfirm = useRef(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);

  if (state.status === 'loading' && !override) return <Skeleton width="120px" height="40px" />;
  if (state.status === 'error' && !override) return null;
  const friendship = override ?? (state.status === 'success' ? state.data : null);
  if (!friendship) return null;

  const run = async (action: () => Promise<Friendship | void>, success: string, next?: Friendship) => {
    setBusy(true);
    try {
      const result = await action();
      setOverride(result ?? next ?? null);
      notifyFriendsChanged();
      toast.success(success);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const openChat = async () => {
    setBusy(true);
    try {
      const conversation = await friendsApi.openConversation(user.id);
      void navigate(`/messages/${conversation.id}`);
    } catch (error) {
      toast.error(getErrorMessage(error));
      setBusy(false);
    }
  };

  const none: Friendship = { status: 'NONE', requestId: null };

  if (friendship.status === 'NONE')
    return (
      <Button
        onClick={() => void run(() => friendsApi.sendFriendRequest(user.id), `Đã gửi lời mời kết bạn tới ${user.fullName}.`)}
        isLoading={busy}
      >
        <UserPlus size={16} aria-hidden="true" />
        Kết bạn
      </Button>
    );

  if (friendship.status === 'OUTGOING')
    return (
      <span className={styles.actionGroup}>
        <span className={styles.statusText}>Đã gửi lời mời kết bạn</span>
        <Button
          variant="secondary"
          isLoading={busy}
          onClick={() =>
            void run(() => friendsApi.removeFriendRequest(friendship.requestId ?? ''), 'Đã hủy lời mời kết bạn.', none)
          }
        >
          Hủy lời mời
        </Button>
      </span>
    );

  if (friendship.status === 'INCOMING')
    return (
      <span className={styles.actionGroup}>
        <Button
          isLoading={busy}
          onClick={() =>
            void run(() => friendsApi.acceptFriendRequest(friendship.requestId ?? ''), `Bạn và ${user.fullName} đã là bạn bè.`)
          }
        >
          <UserCheck size={16} aria-hidden="true" />
          Chấp nhận kết bạn
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void run(() => friendsApi.removeFriendRequest(friendship.requestId ?? ''), 'Đã từ chối lời mời.', none)}
        >
          Từ chối
        </Button>
      </span>
    );

  return (
    <span className={styles.actionGroup}>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" disabled={busy} ref={menuTrigger}>
            <UserCheck size={16} aria-hidden="true" />
            Bạn bè
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            menuTrigger.current?.focus();
            if (pendingConfirm.current) {
              pendingConfirm.current = false;
              setConfirming(true);
            }
          }}
        >
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              pendingConfirm.current = true;
            }}
          >
            Hủy kết bạn
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Button onClick={() => void openChat()} isLoading={busy}>
        <MessageCircle size={16} aria-hidden="true" />
        Nhắn tin
      </Button>
      {confirming && (
        <ConfirmDialog
          title={`Hủy kết bạn với ${user.fullName}?`}
          message="Hai bạn sẽ không nhắn tin riêng được nữa. Tin nhắn cũ vẫn còn để xem lại."
          confirmLabel="Hủy kết bạn"
          isBusy={busy}
          error={confirmError}
          onCancel={() => {
            setConfirming(false);
            setConfirmError(null);
          }}
          onConfirm={() => {
            setBusy(true);
            friendsApi
              .unfriend(user.id)
              .then(() => {
                setOverride(none);
                setConfirming(false);
                notifyFriendsChanged();
                toast.success(`Đã hủy kết bạn với ${user.fullName}.`);
              })
              .catch((error: unknown) => setConfirmError(getErrorMessage(error)))
              .finally(() => setBusy(false));
          }}
        />
      )}
    </span>
  );
}
