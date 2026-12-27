import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type UIEvent } from 'react';
import {
  Bell,
  BellOff,
  PanelLeft as IconChannels,
  Pin as IconPin,
  Plus as IconPlusLucide,
  Search as IconSearchLucide,
  Users,
} from 'lucide-react';
import { useSearchParams } from 'react-router';
import iconCalendar from '../../../assets/figma/com-calendar.svg';
import iconChevron from '../../../assets/figma/chat-chevron.svg';
import iconFolder from '../../../assets/figma/chat-folder.svg';
import iconHashActive from '../../../assets/figma/chat-hash-active.svg';
import iconHash from '../../../assets/figma/chat-hash.svg';
import iconInvite from '../../../assets/figma/chat-invite.svg';
import iconLink from '../../../assets/figma/chat-link.svg';
import iconMembers from '../../../assets/figma/chat-members.svg';
import iconPalette from '../../../assets/figma/chat-palette.svg';
import iconPin from '../../../assets/figma/chat-pin.svg';
import iconSearch from '../../../assets/figma/chat-search.svg';
import iconServer from '../../../assets/figma/chat-server.svg';
import iconSettings from '../../../assets/figma/chat-settings.svg';
import iconTerminal from '../../../assets/figma/chat-terminal.svg';
import iconAbet from '../../../assets/figma/com-abet.svg';
import iconDatabase from '../../../assets/figma/com-database.svg';
import iconComMembers from '../../../assets/figma/com-members.svg';
import iconMegaphone from '../../../assets/figma/com-megaphone.svg';
import iconRules from '../../../assets/figma/com-rules.svg';
import iconComSettings from '../../../assets/figma/com-settings.svg';
import iconSyllabus from '../../../assets/figma/com-syllabus.svg';
import { useAuth } from '../../auth';
import { getErrorMessage } from '../../../services/http-client';
import {
  Avatar,
  ButtonLink,
  ErrorState,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  Skeleton,
  toast,
} from '../../../shared/ui';
import { useChannelMessages, type ChatMessage } from '../hooks/useChat';
import { useReadReceipts } from '../hooks/useReadReceipts';
import { useTyping } from '../hooks/useTyping';
import { isMuted, useNotificationSettings } from '../hooks/useGroupRealtime';
import { chatApi } from '../api';
import type { MentionCandidate } from '../../posts';
import { MembersPanel } from './MembersPanel';
import { NotificationSettingsDialog } from './NotificationSettingsDialog';
import { MAX_PINNED_MESSAGES, type Channel, type ChannelIcon, type ChatRoom, type Message } from '../model/chat-schemas';
import { ChatComposer } from './ChatComposer';
import { CreateChannelDialog } from './CreateChannelDialog';
import { continuesGroup, MessageItem, messageDomId, plainExcerpt } from './MessageItem';
import { ReadReceipts } from './ReadReceipts';
import { TypingIndicator } from './TypingIndicator';
import styles from './ChatWorkspace.module.css';

const CHANNEL_ICONS: Record<ChannelIcon, string> = {
  hash: iconHashActive,
  pin: iconPin,
  members: iconMembers,
  link: iconLink,
  folder: iconFolder,
  terminal: iconTerminal,
  server: iconServer,
  palette: iconPalette,
  megaphone: iconMegaphone,
  calendar: iconCalendar,
};
const HIGHLIGHT_ICONS = { abet: iconAbet, syllabus: iconSyllabus, rules: iconRules };

const compactCount = (count: number) =>
  count >= 1000 ? `${(count / 1000).toFixed(1).replace('.0', '')}k` : String(count);

function ChannelLink({ channel, active, kind, onSelect }: { channel: Channel; active: boolean; kind: ChatRoom['kind']; onSelect: () => void }) {
  const leading = channel.emoji ? (
    <span className={styles.channelEmoji} aria-hidden="true">{channel.emoji}</span>
  ) : channel.icon ? (
    <img src={CHANNEL_ICONS[channel.icon]} alt="" className={styles.channelIcon} />
  ) : (
    <span className={styles.channelHash} aria-hidden="true">#</span>
  );

  return (
    <button
      type="button"
      className={active ? `${styles.channel} ${styles.channelActive}` : styles.channel}
      aria-current={active ? 'page' : undefined}
      onClick={onSelect}
    >
      <span className={styles.channelLabel}>
        {active && kind === 'COMMUNITY' && <span className={styles.activeDot} aria-hidden="true" />}
        {leading}
        <span className={styles.channelName}>{channel.name}</span>
      </span>
      {channel.badge && !active && (
        <span className={`${styles.badge} ${styles[channel.badge.tone]}`}>{channel.badge.text}</span>
      )}
      {(active || (channel.hasUnread && !channel.badge)) && (
        <span className={styles.unreadDot} aria-label={active ? undefined : 'Có tin mới'} />
      )}
    </button>
  );
}

interface SidebarProps {
  room: ChatRoom;
  activeId: string;
  onSelect: (id: string) => void;
  settingsMenu?: ReactNode;
  onInvite?: () => void;
  /** Có quyền thêm kênh (trưởng nhóm / điều hành viên): hiện nút "+" cạnh tên nhóm kênh. */
  onCreateChannel?: () => void;
  /** Hiển thị trong ngăn trượt trên màn hẹp (thay vì cột bên trái). */
  inSheet?: boolean;
}

/** Cộng đồng: "mời" = gửi link; người nhận mở link sẽ xem trước và bấm tham gia. */
async function copyRoomLink() {
  try {
    await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}`);
    toast.success('Đã sao chép liên kết cộng đồng. Gửi cho bạn bè để mời tham gia.');
  } catch {
    toast.error('Không sao chép được liên kết. Hãy sao chép địa chỉ trên thanh trình duyệt.');
  }
}

function Sidebar({ room, activeId, onSelect, settingsMenu, onInvite, onCreateChannel, inSheet = false }: SidebarProps) {
  const isCommunity = room.kind === 'COMMUNITY';
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLSpanElement>(null);

  // Đóng menu khi bấm ra ngoài hoặc nhấn Esc
  useEffect(() => {
    if (!menuOpen) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Element;
      // Hộp thoại mở từ menu (Thành viên, Mời thành viên…) nằm trong portal, ngoài menuRef: bấm trong đó
      // mà đóng menu thì hộp thoại cũng bị gỡ theo.
      if (target.closest?.('[role="dialog"], [role="alertdialog"]')) return;
      if (!menuRef.current?.contains(target)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);
  return (
    <aside className={inSheet ? `${styles.sidebar} ${styles.sidebarInSheet}` : styles.sidebar} aria-label={`Kênh của ${room.name}`}>
      <div className={styles.roomHead}>
        <div className={styles.roomTitleRow}>
          <div className={styles.roomTitle}>
            <h2 className={styles.roomName}>{room.name}</h2>
            <span className={`${styles.badge} ${styles.roomBadge} ${styles[room.badge.tone]}`}>{room.badge.text}</span>
          </div>
          {settingsMenu && (
            <span className={styles.settingsWrap} ref={menuRef}>
              <button
                type="button"
                className={styles.iconBtn}
                aria-label="Cài đặt"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((open) => !open)}
              >
                <img src={isCommunity ? iconComSettings : iconSettings} alt="" />
              </button>
              {/* Luôn gắn, chỉ ẩn: hộp thoại mở từ menu (Thành viên, Mời thành viên…) phải còn sau khi menu đóng. */}
              <div
                className={styles.settingsMenu}
                hidden={!menuOpen}
                onClick={(event) => {
                  if ((event.target as Element).closest('[role="menuitem"]')) setMenuOpen(false);
                }}
              >
                {settingsMenu}
              </div>
            </span>
          )}
        </div>
        <p className={styles.roomSubtitle}>{room.subtitle}</p>
        {isCommunity && onInvite && (
          <button type="button" className={styles.inviteWide} onClick={onInvite}>
            <img src={iconInvite} alt="" />
            Mời bạn cùng lớp
          </button>
        )}
      </div>
      <nav className={styles.channelTree}>
        {room.channelGroups.map((group, index) => (
          <section key={group.id} className={styles.group}>
            <div className={styles.groupHead}>
              <h3 className={styles.groupName}>
                {!isCommunity && <img src={iconChevron} alt="" className={styles.chevron} />}
                {group.name}
                {isCommunity && <img src={iconChevron} alt="" className={styles.chevron} />}
              </h3>
              {onCreateChannel && index === 0 && (
                <button type="button" className={styles.groupAction} onClick={onCreateChannel} aria-label="Tạo kênh mới" title="Tạo kênh mới">
                  <IconPlusLucide size={14} aria-hidden="true" />
                </button>
              )}
            </div>
            <div className={styles.channels}>
              {group.channels.map((channel) => (
                <ChannelLink
                  key={channel.id}
                  channel={channel}
                  kind={room.kind}
                  active={channel.id === activeId}
                  onSelect={() => onSelect(channel.id)}
                />
              ))}
            </div>
          </section>
        ))}
      </nav>
    </aside>
  );
}

function MemberStack({ room }: { room: ChatRoom }) {
  return (
    <span className={styles.stack}>
      {room.memberPreview.map((member) => (
        <Avatar key={member.id} name={member.fullName} src={member.avatarUrl} className={styles.stackAvatar} />
      ))}
      {room.kind === 'COMMUNITY' && room.memberCount > room.memberPreview.length && (
        <span className={styles.stackMore}>+{compactCount(room.memberCount - room.memberPreview.length)}</span>
      )}
    </span>
  );
}

interface ChatWorkspaceProps {
  room: ChatRoom;
  /** Thay ô soạn tin, ví dụ thanh mời tham gia khi người xem chưa là thành viên. */
  composer?: ReactNode;
  /** Nội dung menu mở từ nút bánh răng, ví dụ nút Rời cộng đồng. */
  settingsMenu?: ReactNode;
}

const REVOKED_TEXT: Record<string, string> = {
  KICKED: 'Bạn đã bị mời ra khỏi nhóm này.',
  BANNED: 'Bạn đã bị chặn khỏi nhóm này.',
  LEFT: 'Bạn đã rời nhóm này.',
  CHANNEL_DELETED: 'Kênh này đã bị xóa.',
};

/** Bỏ dấu, viết thường: gõ "@khoa" vẫn gợi ý "Đặng Khoa". */
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

const MEMBERS_OPEN_KEY = 'unispace-members-open';
/** Từ bề rộng này trở lên cột thành viên nằm cạnh khung chat; hẹp hơn thì mở dạng ngăn trượt. */
const MEMBERS_INLINE_QUERY = '(min-width: 1280px)';

/** Còn cách đáy bao nhiêu px thì coi như đang ở cuối (tự cuộn khi có tin mới). */
const NEAR_BOTTOM = 80;
/** Cuộn lên gần đỉnh bao nhiêu px thì tải tin cũ hơn. */
const NEAR_TOP = 60;

/** Màn hình chat dùng chung cho Không gian nhóm (SPACE) và Cộng đồng môn học (COMMUNITY). */
export function ChatWorkspace({ room: loadedRoom, composer, settingsMenu }: ChatWorkspaceProps) {
  // Kênh vừa tạo được thêm ngay vào danh sách, không cần tải lại cả phòng
  const [addedChannels, setAddedChannels] = useState<Channel[]>([]);
  const room = useMemo(() => {
    if (addedChannels.length === 0) return loadedRoom;
    const [first, ...rest] = loadedRoom.channelGroups;
    const known = new Set(first.channels.map((item) => item.id));
    return {
      ...loadedRoom,
      channelGroups: [{ ...first, channels: [...first.channels, ...addedChannels.filter((item) => !known.has(item.id))] }, ...rest],
    };
  }, [loadedRoom, addedChannels]);
  const [creatingChannel, setCreatingChannel] = useState(false);
  const canCreateChannel = room.canPost && (room.viewerRole === 'OWNER' || room.viewerRole === 'MODERATOR');
  const isCommunity = room.kind === 'COMMUNITY';
  const allChannels = useMemo(() => room.channelGroups.flatMap((group) => group.channels), [room]);
  const [searchParams, setSearchParams] = useSearchParams();
  const channel = allChannels.find((item) => item.id === searchParams.get('channel')) ?? allChannels[0];
  const { user } = useAuth();
  const viewer = useMemo(
    () => (user ? { id: user.id, fullName: user.fullName, avatarUrl: null, role: room.viewerRole } : null),
    [user, room.viewerRole],
  );
  const chat = useChannelMessages(channel.id, viewer);
  const typing = useTyping(channel.id);
  const isMember = room.viewerRole !== null;
  // F13: đã xem chỉ có ở Space; cộng đồng quá đông
  const receipts = useReadReceipts({
    channelId: channel.id,
    items: chat.items,
    enabled: !isCommunity && isMember && chat.load.status === 'ready' && !chat.revoked,
  });
  const lastSent = chat.items.filter((m) => m.status === 'sent').at(-1);
  const readers = lastSent ? receipts.readersOf(lastSent.id).filter((r) => r.id !== user?.id && r.id !== lastSent.author.id) : [];
  const hasReaders = readers.length > 0;
  const [membersOpen, setMembersOpen] = useState(() => localStorage.getItem(MEMBERS_OPEN_KEY) !== 'false');
  const [membersSheetOpen, setMembersSheetOpen] = useState(false);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const notifySettings = useNotificationSettings(user?.id ?? null);
  const notify = notifySettings.get(room.kind, room.id);
  const isSilent = isMuted(notify) || notify.level === 'NONE';

  const toggleMembers = () => {
    if (window.matchMedia?.(MEMBERS_INLINE_QUERY).matches ?? true) {
      setMembersOpen((open) => {
        localStorage.setItem(MEMBERS_OPEN_KEY, String(!open));
        return !open;
      });
    } else {
      setMembersSheetOpen(true);
    }
  };

  // Gợi ý nhắc tên: thành viên nhóm (tải một lần cho mỗi kênh), trừ chính mình.
  const membersCache = useRef<{ channelId: string; list: Promise<MentionCandidate[]> } | null>(null);
  const mentionSearch = useCallback(
    async (q: string) => {
      if (membersCache.current?.channelId !== channel.id) {
        membersCache.current = {
          channelId: channel.id,
          list: chatApi.getChannelMembers(channel.id).then((data) =>
            [...data.online, ...data.offline].map((m) => ({ id: m.id, fullName: m.fullName, avatarUrl: m.avatarUrl, universityName: null })),
          ),
        };
        membersCache.current.list.catch(() => {
          membersCache.current = null;
        });
      }
      const needle = fold(q);
      return (await membersCache.current.list).filter((m) => m.id !== user?.id && fold(m.fullName).includes(needle)).slice(0, 6);
    },
    [channel.id, user?.id],
  );
  const [query, setQuery] = useState('');
  const [pinsOpen, setPinsOpen] = useState(true);
  // "Xem" ở thanh tin ghim: tin cần tới (tải thêm tin cũ nếu chưa có) và tin đang nháy nền
  const [jumpTo, setJumpTo] = useState<{ id: string; tries: number } | null>(null);
  const [flashId, setFlashId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [newCount, setNewCount] = useState(0);
  const [channelsOpen, setChannelsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const streamRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const prepend = useRef<{ height: number; top: number } | null>(null);
  const lastId = useRef<string | null>(null);

  const visible = query.trim()
    ? chat.items.filter((message) => message.content.toLowerCase().includes(query.trim().toLowerCase()))
    : chat.items;
  const canDeleteOthers = room.viewerRole === 'OWNER' || room.viewerRole === 'MODERATOR';
  const canPin = room.canPost && canDeleteOthers;
  const pinFull = chat.pins.length >= MAX_PINNED_MESSAGES;

  const togglePin = async (message: Message) => {
    const pin = message.pinnedAt === null;
    try {
      await chat.setPinned(message.id, pin);
      if (pin) setPinsOpen(true);
      toast.success(pin ? 'Đã ghim tin lên đầu kênh.' : 'Đã bỏ ghim tin.');
    } catch (error) {
      toast.error(getErrorMessage(error));
    }
  };

  const scrollToBottom = useCallback(() => {
    const stream = streamRef.current;
    if (stream) stream.scrollTop = stream.scrollHeight;
    atBottom.current = true;
    setNewCount(0);
  }, []);

  // Giữ vị trí khi chèn tin cũ lên đầu; tin mới ở cuối thì tự cuộn nếu đang ở đáy hoặc là tin mình gửi.
  useLayoutEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    if (prepend.current) {
      stream.scrollTop = stream.scrollHeight - prepend.current.height + prepend.current.top;
      prepend.current = null;
      return;
    }
    const last = chat.items[chat.items.length - 1];
    const lastKey = last ? last.id : null;
    if (lastKey === lastId.current) return;
    const isNewTail = lastId.current !== null;
    lastId.current = lastKey;
    if (!isNewTail || atBottom.current || last?.author.id === viewer?.id) scrollToBottom();
    else setNewCount((count) => count + 1);
  }, [chat.items, viewer?.id, scrollToBottom]);

  // Hàng ảnh đã xem hiện ra làm luồng cao thêm: đang ở đáy thì giữ ở đáy
  useLayoutEffect(() => {
    const stream = streamRef.current;
    if (stream && hasReaders && atBottom.current) stream.scrollTop = stream.scrollHeight;
  }, [hasReaders, lastSent?.id]);

  useEffect(() => {
    lastId.current = null;
    atBottom.current = true;
    setNewCount(0);
    setReplyTo(null);
    setJumpTo(null);
  }, [channel.id]);

  // Tới tin ghim: có trong luồng thì cuộn tới + focus + nháy nền; chưa có thì tải thêm tin cũ (tối đa 10 trang)
  useEffect(() => {
    if (!jumpTo || chat.isLoadingOlder) return;
    const target = document.getElementById(messageDomId(jumpTo.id));
    if (target) {
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
      target.focus({ preventScroll: true });
      setFlashId(jumpTo.id);
      setJumpTo(null);
      return;
    }
    if (chat.hasOlder && jumpTo.tries < 10) {
      loadOlder(); // giữ nguyên vị trí cuộn như khi người dùng tự kéo lên
      setJumpTo({ id: jumpTo.id, tries: jumpTo.tries + 1 });
      return;
    }
    toast.error('Không tìm thấy tin này trong kênh. Có thể tin đã bị xóa.');
    setJumpTo(null);
  }, [jumpTo, chat]);

  useEffect(() => {
    if (!flashId) return;
    const timer = window.setTimeout(() => setFlashId(null), 2000);
    return () => window.clearTimeout(timer);
  }, [flashId]);

  const viewPin = (messageId: string) => {
    setQuery(''); // tin ghim có thể đang bị bộ lọc tìm kiếm ẩn
    setJumpTo({ id: messageId, tries: 0 });
  };

  const loadOlder = () => {
    const stream = streamRef.current;
    if (!stream || !chat.hasOlder || chat.isLoadingOlder) return;
    prepend.current = { height: stream.scrollHeight, top: stream.scrollTop };
    void chat.loadOlder().catch(() => {
      prepend.current = null;
    });
  };

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
    if (atBottom.current) setNewCount(0);
    if (el.scrollTop < NEAR_TOP) loadOlder();
  };

  const selectChannel = (id: string) => {
    setQuery('');
    setChannelsOpen(false);
    setSearchParams({ channel: id }, { replace: true });
  };

  const readOnlyBar = (
    <div className={styles.readOnlyBar} role="note">
      {isCommunity ? 'Bạn đang xem trước cộng đồng này, tham gia để nhắn tin.' : 'Nhóm đã đóng: bạn chỉ xem được tin nhắn.'}
    </div>
  );

  return (
    <div className={`${styles.root} ${isCommunity ? styles.community : styles.space}`}>
      <Sidebar
        room={room}
        activeId={channel.id}
        onSelect={selectChannel}
        settingsMenu={settingsMenu}
        onInvite={isCommunity ? () => void copyRoomLink() : undefined}
        onCreateChannel={canCreateChannel ? () => setCreatingChannel(true) : undefined}
      />

      {/* Màn hẹp: cột kênh ẩn đi, mở bằng nút "Kênh" trên thanh tiêu đề. */}
      <Sheet open={channelsOpen} onOpenChange={setChannelsOpen}>
        <SheetContent side="left" className={styles.channelSheet}>
          <SheetTitle className={styles.srOnly}>Kênh của {room.name}</SheetTitle>
          <SheetDescription className={styles.srOnly}>Chọn kênh để xem tin nhắn.</SheetDescription>
          <Sidebar
            room={room}
            activeId={channel.id}
            onSelect={selectChannel}
            settingsMenu={settingsMenu}
            onInvite={isCommunity ? () => void copyRoomLink() : undefined}
            onCreateChannel={
              canCreateChannel
                ? () => {
                    setChannelsOpen(false);
                    setCreatingChannel(true);
                  }
                : undefined
            }
            inSheet
          />
        </SheetContent>
      </Sheet>

      <section className={styles.main} aria-label={`Kênh #${channel.name}`}>
        <header className={searchOpen ? `${styles.topBar} ${styles.topBarSearching}` : styles.topBar}>
          <div className={styles.topLeft}>
            <button
              type="button"
              className={`${styles.iconBtn} ${styles.mobileOnly}`}
              aria-label="Kênh"
              aria-expanded={channelsOpen}
              onClick={() => setChannelsOpen(true)}
            >
              <IconChannels size={20} aria-hidden="true" />
            </button>
            <h1 className={styles.channelTitle}>
              {isCommunity ? <span className={styles.titleHash}>#</span> : <img src={iconHash} alt="" />}
              {channel.name}
            </h1>
            {isCommunity && (
              <div className={styles.tabs}>
                <span className={styles.tab}>
                  <img src={iconComMembers} alt="" />
                  Giảng viên &amp; Sinh viên
                  <span className={styles.tabCount}>{room.memberCount.toLocaleString('vi-VN')}</span>
                </span>
              </div>
            )}
          </div>
          <div className={styles.topRight}>
            {chat.pins.length > 0 && (
              <button
                type="button"
                className={styles.pinToggle}
                aria-expanded={pinsOpen}
                aria-controls="pinned-messages"
                aria-label={`${chat.pins.length} tin đã ghim`}
                onClick={() => setPinsOpen((open) => !open)}
              >
                <IconPin size={14} aria-hidden="true" />
                <span aria-hidden="true">{chat.pins.length}</span>
                <span className={styles.pinToggleText} aria-hidden="true">
                  ghim
                </span>
              </button>
            )}
            <label className={styles.search}>
              <img src={iconSearch} alt="" className={styles.searchIcon} />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Tìm trong các tin đã tải..."
                aria-label="Tìm kiếm tin nhắn"
              />
            </label>
            <button
              type="button"
              className={`${styles.iconBtn} ${styles.mobileOnly}`}
              aria-label={searchOpen ? 'Đóng tìm kiếm tin nhắn' : 'Tìm kiếm tin nhắn'}
              aria-pressed={searchOpen}
              onClick={() => {
                if (searchOpen) setQuery('');
                setSearchOpen((open) => !open);
              }}
            >
              <IconSearchLucide size={20} aria-hidden="true" />
            </button>
            {isMember && (
              <button
                type="button"
                className={styles.iconBtn}
                aria-label={isSilent ? 'Cài đặt thông báo (đang tắt)' : 'Cài đặt thông báo'}
                title="Cài đặt thông báo"
                onClick={() => setNotifyOpen(true)}
              >
                {isSilent ? <BellOff size={20} aria-hidden="true" /> : <Bell size={20} aria-hidden="true" />}
              </button>
            )}
            <button
              type="button"
              className={styles.iconBtn}
              aria-label="Danh sách thành viên"
              aria-pressed={membersOpen}
              title={membersOpen ? 'Ẩn danh sách thành viên' : 'Hiện danh sách thành viên'}
              onClick={toggleMembers}
            >
              <Users size={20} aria-hidden="true" />
            </button>
            <span className={styles.people}>
              <MemberStack room={room} />
              {isCommunity && (
                <button type="button" className={styles.invite} onClick={() => void copyRoomLink()}>
                  Mời bạn
                </button>
              )}
            </span>
          </div>
        </header>

        {chat.connection === 'reconnecting' && !chat.revoked && (
          <div className={styles.connectionBanner} role="status">
            Đang kết nối lại…
          </div>
        )}

        {!chat.revoked && chat.pins.length > 0 && pinsOpen && (
          <section id="pinned-messages" className={styles.pinnedBar} aria-labelledby="pinned-messages-title">
            <p id="pinned-messages-title" className={styles.pinnedTitle}>
              Tin đã ghim
              {canPin && (
                <span className={styles.pinnedHint}>
                  {chat.pins.length}/{MAX_PINNED_MESSAGES}
                  {pinFull && ' · bỏ ghim một tin để ghim tin khác'}
                </span>
              )}
            </p>
            <ul className={styles.pinnedList}>
              {chat.pins.map((pin) => {
                const excerpt = plainExcerpt(pin.content) || (pin.attachments.length ? 'Tệp đính kèm' : '');
                return (
                  <li key={pin.id} className={styles.pinnedItem}>
                    <IconPin size={14} aria-hidden="true" className={styles.pinnedIcon} />
                    <button
                      type="button"
                      className={styles.pinnedJump}
                      onClick={() => viewPin(pin.id)}
                      aria-label={`Xem tin ghim của ${pin.author.fullName}: ${excerpt}`}
                    >
                      <strong>{pin.author.fullName}</strong>
                      <span>{excerpt}</span>
                    </button>
                    {canPin && (
                      <button
                        type="button"
                        className={styles.pinnedUnpin}
                        onClick={() => void togglePin(pin)}
                        aria-label={`Bỏ ghim tin của ${pin.author.fullName}`}
                      >
                        Bỏ ghim
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {chat.revoked ? (
          <div className={styles.stream}>
            <ErrorState
              title="Không còn quyền xem kênh"
              message={REVOKED_TEXT[chat.revoked] ?? 'Bạn không còn quyền xem kênh này.'}
              action={
                <ButtonLink to="/" variant="secondary">
                  Về bảng tin
                </ButtonLink>
              }
            />
          </div>
        ) : (
          <div className={styles.streamWrap}>
            <div className={styles.stream} ref={streamRef} onScroll={onScroll} aria-live="polite">
              {isCommunity && !chat.hasOlder && (
                <div className={styles.welcome}>
                  <span className={styles.welcomeIcon}>
                    <img src={iconDatabase} alt="" />
                  </span>
                  <h2 className={styles.welcomeTitle}>
                    Chào mừng đến với <span>#{channel.name}</span>!
                  </h2>
                  <p className={styles.welcomeText}>{room.description}</p>
                  {chat.load.status === 'ready' && chat.items.length === 0 && (
                    <p className={styles.welcomeText}>Chưa có tin nhắn nào. Hãy mở đầu cuộc trò chuyện!</p>
                  )}
                  {room.highlights.length > 0 && (
                    <div className={styles.highlights}>
                      {room.highlights.map((item) => (
                        <span key={item.icon} className={styles.highlight}>
                          <img src={HIGHLIGHT_ICONS[item.icon]} alt="" />
                          {item.text}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {chat.load.status === 'loading' && (
                <div className={styles.loading} role="status" aria-label="Đang tải tin nhắn">
                  <Skeleton height="64px" />
                  <Skeleton height="64px" />
                </div>
              )}
              {chat.load.status === 'error' && (
                <ErrorState title="Không tải được tin nhắn" message={chat.load.message} onRetry={chat.retryLoad} />
              )}
              {chat.load.status === 'ready' && (
                <>
                  {chat.hasOlder && (
                    <button type="button" className={styles.loadOlder} onClick={loadOlder} disabled={chat.isLoadingOlder}>
                      {chat.isLoadingOlder ? 'Đang tải tin cũ…' : 'Tải tin cũ hơn'}
                    </button>
                  )}
                  {visible.map((message, index) => {
                    const isMine = message.author.id === viewer?.id;
                    return (
                      <Fragment key={message.clientId && message.status !== 'sent' ? message.clientId : message.id}>
                        <MessageItem
                          continued={continuesGroup(visible[index - 1], message)}
                          message={message}
                          kind={room.kind}
                          canReply={room.canPost}
                          canEdit={room.canPost && isMine}
                          canDelete={room.canPost && (isMine || canDeleteOthers)}
                          onReply={setReplyTo}
                          onEdit={chat.edit}
                          onDelete={chat.remove}
                          onRetry={chat.retrySend}
                          onDiscard={chat.discard}
                          onTogglePin={canPin ? togglePin : undefined}
                          pinFull={pinFull}
                          flash={flashId === message.id}
                          viewerId={viewer?.id}
                        />
                        {!query && message.id === lastSent?.id && <ReadReceipts readers={readers} />}
                      </Fragment>
                    );
                  })}
                  {/* Cộng đồng đã có thẻ chào mừng ở đầu kênh: không thêm dòng "chưa có tin nhắn" lặp ý. */}
                  {visible.length === 0 && (query || !(isCommunity && !chat.hasOlder)) && (
                    <p className={styles.empty}>
                      {query ? 'Không có tin nhắn nào khớp từ khóa.' : 'Chưa có tin nhắn nào. Hãy mở đầu cuộc trò chuyện!'}
                    </p>
                  )}
                </>
              )}
            </div>
            {newCount > 0 && (
              <button type="button" className={styles.newMessages} onClick={scrollToBottom}>
                {newCount} tin mới ↓
              </button>
            )}
          </div>
        )}

        {!chat.revoked && !composer && <TypingIndicator typers={typing.typers} />}
        {!chat.revoked &&
          (composer ??
            (room.canPost ? (
              <ChatComposer
                kind={room.kind}
                channelName={channel.name}
                replyTo={replyTo}
                onCancelReply={() => setReplyTo(null)}
                onSend={chat.send}
                mentionSearch={mentionSearch}
                onInput={typing.onInput}
              />
            ) : (
              readOnlyBar
            )))}
      </section>

      {membersOpen && <MembersPanel channelId={channel.id} className={styles.membersInline} />}
      <Sheet open={membersSheetOpen} onOpenChange={setMembersSheetOpen}>
        <SheetContent side="right" className={styles.membersSheet}>
          <SheetTitle className={styles.srOnly}>Thành viên của {room.name}</SheetTitle>
          <SheetDescription className={styles.srOnly}>Ai đang trực tuyến trong nhóm.</SheetDescription>
          <MembersPanel channelId={channel.id} />
        </SheetContent>
      </Sheet>

      {notifyOpen && user && (
        <NotificationSettingsDialog
          kind={room.kind}
          groupId={room.id}
          groupName={room.name}
          userId={user.id}
          onClose={() => setNotifyOpen(false)}
        />
      )}

      {creatingChannel && (
        <CreateChannelDialog
          room={room}
          onClose={() => setCreatingChannel(false)}
          onCreated={(created) => {
            setAddedChannels((list) => [
              ...list,
              { id: created.id, name: created.name, icon: null, emoji: null, badge: null, hasUnread: false },
            ]);
            setCreatingChannel(false);
            selectChannel(created.id);
            toast.success(`Đã tạo kênh #${created.name}.`);
          }}
        />
      )}
    </div>
  );
}
