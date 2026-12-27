import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAsyncData } from '../../../shared/hooks/use-async-data';
import { toast } from '../../../shared/ui';
import { chatApi } from '../api';
import { onUserEvent } from '../api/chat-api';
import {
  DEFAULT_NOTIFY_LEVEL,
  groupMessageEventSchema,
  isMuted,
  type ChannelMember,
  type ChannelMembers,
  type GroupKind,
  type MuteFor,
  type NotificationSetting,
  type NotifyLevel,
} from '../model/chat-schemas';

// ---- Thành viên trực tuyến ----

const ROLE_ORDER = { OWNER: 0, MODERATOR: 1, MEMBER: 2 } as const;

/** Cùng thứ tự với BE: trưởng nhóm, điều hành viên, thành viên, rồi theo tên. */
export function sortMembers(list: ChannelMember[]) {
  return [...list].sort(
    (a, b) => (a.role ? ROLE_ORDER[a.role] : 3) - (b.role ? ROLE_ORDER[b.role] : 3) || a.fullName.localeCompare(b.fullName, 'vi'),
  );
}

/** Đổi trạng thái một người đã có trong danh sách; null = người đó không có trong danh sách (đã cắt bớt). */
export function applyPresence(data: ChannelMembers, userId: string, online: boolean): ChannelMembers | null {
  const inOnline = data.online.find((m) => m.id === userId);
  const inOffline = data.offline.find((m) => m.id === userId);
  const member = inOnline ?? inOffline;
  if (!member) return null;
  if ((online && inOnline) || (!online && inOffline)) return data;
  return online
    ? {
        onlineCount: data.onlineCount + 1,
        offlineCount: Math.max(0, data.offlineCount - 1),
        online: sortMembers([...data.online, member]),
        offline: data.offline.filter((m) => m.id !== userId),
      }
    : {
        onlineCount: Math.max(0, data.onlineCount - 1),
        offlineCount: data.offlineCount + 1,
        online: data.online.filter((m) => m.id !== userId),
        offline: sortMembers([...data.offline, member]),
      };
}

/**
 * Thành viên của nhóm chứa kênh, cập nhật realtime theo PRESENCE_CHANGED. Người chưa có trong danh sách
 * (cộng đồng đông, danh sách đã cắt bớt) thì tải lại sau một nhịp; kết nối lại thì tải lại cả danh sách.
 */
export function useChannelMembers(channelId: string) {
  const { state, retry, refresh } = useAsyncData(`channel-members:${channelId}`, (signal) => chatApi.getChannelMembers(channelId, signal));
  const [data, setData] = useState<ChannelMembers | null>(null);
  const dataRef = useRef<ChannelMembers | null>(null);

  useEffect(() => {
    if (state.status === 'success') setData(state.data);
    if (state.status === 'loading') setData(null);
  }, [state]);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const offPresence = onUserEvent('PRESENCE_CHANGED', (payload) => {
      const { userId, online } = (payload ?? {}) as { userId?: unknown; online?: unknown };
      if (typeof userId !== 'string' || typeof online !== 'boolean' || !dataRef.current) return;
      const next = applyPresence(dataRef.current, userId, online);
      if (next) {
        setData(next);
        return;
      }
      clearTimeout(timer);
      timer = setTimeout(retry, 1500);
    });
    const offConnect = onUserEvent('connect', () => retry());
    const offRole = onUserEvent('GROUP_ROLE_CHANGED', refresh);
    return () => {
      offPresence();
      offConnect();
      offRole();
      clearTimeout(timer);
    };
  }, [retry, refresh]);

  return { state, data, retry };
}

// ---- Cài đặt thông báo theo nhóm (một bản dùng chung cho thanh trái và hộp thoại) ----

const keyOf = (kind: GroupKind, groupId: string) => `${kind}:${groupId}`;

let settings = new Map<string, NotificationSetting>();
let loadedFor: string | null = null;
const settingListeners = new Set<() => void>();
const notifySettings = () => settingListeners.forEach((listener) => listener());

function subscribeSettings(listener: () => void) {
  settingListeners.add(listener);
  return () => settingListeners.delete(listener);
}

function loadSettings(userId: string) {
  if (loadedFor === userId) return;
  loadedFor = userId;
  settings = new Map();
  notifySettings();
  chatApi
    .listNotificationSettings()
    .then((items) => {
      if (loadedFor !== userId) return;
      settings = new Map(items.map((item) => [keyOf(item.kind, item.groupId), item]));
      notifySettings();
    })
    .catch(() => {
      if (loadedFor === userId) loadedFor = null; // lần sau thử lại
    });
}

/** Cài đặt thông báo của người dùng hiện tại; nhóm chưa chỉnh dùng mặc định (Space: mọi tin, cộng đồng: khi được nhắc). */
export function useNotificationSettings(userId: string | null) {
  useEffect(() => {
    if (userId) loadSettings(userId);
  }, [userId]);
  const snapshot = useSyncExternalStore(subscribeSettings, () => settings);

  const get = useCallback(
    (kind: GroupKind, groupId: string): NotificationSetting =>
      snapshot.get(keyOf(kind, groupId)) ?? { kind, groupId, level: DEFAULT_NOTIFY_LEVEL[kind], mutedUntil: null },
    [snapshot],
  );

  const update = useCallback(async (kind: GroupKind, groupId: string, input: { level?: NotifyLevel; muteFor?: MuteFor }) => {
    const saved = await chatApi.updateNotificationSetting(kind, groupId, input);
    settings = new Map(settings).set(keyOf(kind, groupId), saved);
    notifySettings();
    return saved;
  }, []);

  return { get, update };
}

// ---- Tin mới trong nhóm: số chưa đọc ở thanh trái và toast ----

/** Trang đang mở là trang của nhóm này. */
function isViewingGroup(pathname: string, kind: GroupKind, groupId: string) {
  const base = `/${kind === 'SPACE' ? 'spaces' : 'communities'}/${groupId}`;
  return pathname === base || pathname.startsWith(`${base}/`);
}

export const groupPath = (kind: GroupKind, groupId: string, channelId?: string) =>
  `/${kind === 'SPACE' ? 'spaces' : 'communities'}/${encodeURIComponent(groupId)}${channelId ? `?channel=${encodeURIComponent(channelId)}` : ''}`;

/**
 * Nghe GROUP_MESSAGE (BE đã lọc theo cài đặt của từng người): nhóm không đang mở thì tăng số chưa đọc và hiện
 * toast "Tên trong Nhóm · #kênh". Mở trang nhóm thì xóa số của nhóm đó.
 */
export function useGroupUnread() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [counts, setCounts] = useState<Record<string, number>>({});
  const pathRef = useRef(pathname);

  useEffect(() => {
    pathRef.current = pathname;
    setCounts((current) => {
      const opened = Object.keys(current).filter((key) => {
        const [kind, groupId] = key.split(':') as [GroupKind, string];
        return isViewingGroup(pathname, kind, groupId);
      });
      if (!opened.length) return current;
      const next = { ...current };
      opened.forEach((key) => delete next[key]);
      return next;
    });
  }, [pathname]);

  useEffect(
    () =>
      onUserEvent('GROUP_MESSAGE', (payload) => {
        const parsed = groupMessageEventSchema.safeParse(payload);
        if (!parsed.success) return;
        const event = parsed.data;
        if (isViewingGroup(pathRef.current, event.kind, event.groupId)) return;
        const key = keyOf(event.kind, event.groupId);
        setCounts((current) => ({ ...current, [key]: (current[key] ?? 0) + 1 }));
        toast(
          event.mentioned
            ? `${event.authorName} nhắc đến bạn trong ${event.groupName}`
            : `${event.authorName} trong ${event.groupName} · #${event.channelName}`,
          {
            description: event.excerpt,
            action: { label: 'Xem', onClick: () => navigate(groupPath(event.kind, event.groupId, event.channelId)) },
          },
        );
      }),
    [navigate],
  );

  const countOf = useCallback((kind: GroupKind, groupId: string) => counts[keyOf(kind, groupId)] ?? 0, [counts]);
  return { countOf };
}

export { isMuted };
