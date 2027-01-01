// Mock Chat API, dùng khi VITE_USE_MOCK_API=true. Cùng chữ ký hàm với chat-api.ts.
// shortcut: tin nhắn chỉ nằm trong bộ nhớ (F5 là mất tin vừa gửi); đủ cho demo giao diện.
import avatarKhoa from '../../../assets/figma/avatar-khoa.png';
import avatarLeNam from '../../../assets/figma/avatar-le-nam.png';
import avatarMai from '../../../assets/figma/avatar-mai.png';
import avatarMai2 from '../../../assets/figma/avatar-mai-2.png';
import avatarThayA from '../../../assets/figma/avatar-thay-a.png';
import avatarTuan from '../../../assets/figma/avatar-tran-tuan.png';
import { ApiError } from '../../../services/http-client';
import { MOCK_COMMUNITIES } from '../../../test/mock-communities';
import { mockDb } from '../../../test/mock-db';
import {
  DEFAULT_NOTIFY_LEVEL,
  type ChannelMember,
  type ChannelMembers,
  type ChannelReader,
  type GroupKind,
  type MuteFor,
  type NotificationSetting,
  type NotifyLevel,
  MAX_PINNED_MESSAGES,
  MESSAGE_PAGE_SIZE,
  type Channel,
  type ChatEvent,
  type ChatRoom,
  type ConnectionStatus,
  type GroupRole,
  type Message,
  type MessagePage,
  type MessageQuery,
  type RoomSummary,
  type SendMessageInput,
} from '../model/chat-schemas';

const ch = (id: string, name: string, extra: Partial<Channel> = {}): Channel => ({
  id, name, icon: null, emoji: null, badge: null, hasUnread: false, ...extra,
});

const LE_NAM = { id: 'u-le-nam', fullName: 'Lê Nam', avatarUrl: avatarLeNam };
const TUAN = { id: 'u-tran-tuan', fullName: 'Trần Minh Tuấn', avatarUrl: avatarTuan };
const MAI = { id: 'u-mai', fullName: 'Nguyễn Thị Mai', avatarUrl: avatarMai };
const THAY_A = { id: 'u-thay-a', fullName: 'ThS. Nguyễn Văn A', avatarUrl: avatarThayA };
const KHOA = { id: 'u-khoa', fullName: 'Đặng Khoa', avatarUrl: avatarKhoa };

type RoomBase = Omit<ChatRoom, 'viewerRole' | 'canPost'>;

const ROOMS: RoomBase[] = [
  {
    id: 'expense-tracker',
    kind: 'SPACE',
    name: 'Expense Tracker',
    badge: { text: 'ĐỒ ÁN', tone: 'green' },
    subtitle: 'Kỳ 1 • Nhóm 04 (HCMUTE)',
    description: '',
    channelGroups: [
      {
        id: 'g-info',
        name: 'Thông tin chung',
        channels: [
          ch('et-chung', 'chung', { icon: 'hash', hasUnread: true }),
          ch('et-ghim', 'thong-bao-ghim', { icon: 'pin', badge: { text: '3', tone: 'muted' } }),
          ch('et-tv', 'thanh-vien-nhom', { icon: 'members', badge: { text: '4', tone: 'green' } }),
          ch('et-lk', 'lien-ket-nhom', { icon: 'link', badge: { text: '5', tone: 'accent' } }),
          ch('et-api', 'tai-lieu-api', { icon: 'folder' }),
        ],
      },
      {
        id: 'g-roles',
        name: 'Phân công & Chuyên môn',
        channels: [
          ch('et-fe', 'frontend-react', { icon: 'terminal', badge: { text: 'v1.2', tone: 'neutral' } }),
          ch('et-be', 'backend-dotnet', { icon: 'server' }),
          ch('et-ui', 'ui-ux-design', { icon: 'palette' }),
        ],
      },
    ],
    memberCount: 4,
    memberPreview: [LE_NAM, TUAN, MAI],
    highlights: [],
  },
  {
    id: 'csdl-db01',
    kind: 'COMMUNITY',
    name: 'Cơ sở dữ liệu',
    badge: { text: 'IT204', tone: 'solid' },
    subtitle: 'Khoa CNTT - HCMUTE • HK2 (2026-2027)',
    description:
      'Không gian học tập trung tâm môn Cơ sở dữ liệu (Database Systems - IT204). Nơi trao đổi học thuật, thông báo tiến độ bài tập lớn, giải đáp kỹ thuật SQL/NoSQL và chuẩn hóa dữ liệu cùng Giảng viên và Trợ giảng.',
    channelGroups: [
      {
        id: 'c-info',
        name: 'Thông tin & Quy chuẩn',
        channels: [
          ch('db-general', 'general-csdl', { hasUnread: true }),
          ch('db-info', 'thong-tin-mon-hoc', { emoji: 'ℹ️', badge: { text: '3 TC', tone: 'muted' } }),
          ch('db-pin', 'tai-nguyen-ghim', { emoji: '📌', badge: { text: '8', tone: 'accent' } }),
          ch('db-ta', 'giang-vien-tro-giang', { emoji: '👥', badge: { text: '2', tone: 'neutral' } }),
          ch('db-noti', 'thong-bao-giang-vien', { icon: 'megaphone', badge: { text: '2', tone: 'red' } }),
          ch('db-deadline', 'de-cuong-deadline', { icon: 'calendar' }),
        ],
      },
      {
        id: 'c-talk',
        name: 'Thảo luận học thuật',
        channels: [
          ch('db-midterm', 'on-thi-giua-ky', { emoji: '🔥', badge: { text: 'Hot', tone: 'red' } }),
          ch('db-sql', 'hoi-dap-sql-nosql'),
          ch('db-ask-ta', 'giai-dap-cung-ta', { badge: { text: 'TA', tone: 'accent' } }),
        ],
      },
      {
        id: 'c-team',
        name: 'Tìm đồng đội & Đồ án',
        channels: [
          ch('db-team', 'tim-team-do-an-lon', { badge: { text: 'Tuyển', tone: 'green' } }),
          ch('db-share', 'chia-se-source-tai-lieu'),
        ],
      },
    ],
    memberCount: 1240,
    memberPreview: [THAY_A, KHOA, LE_NAM],
    highlights: [
      { icon: 'abet', text: 'Chuẩn đầu ra ABET' },
      { icon: 'syllabus', text: 'Đề cương 15 tuần' },
      { icon: 'rules', text: 'Quy chuẩn thảo luận văn minh' },
    ],
  },
];

/** Phòng chưa có dữ liệu chi tiết: dựng khung tối thiểu để vẫn mở được. */
function simpleRoom(summary: RoomSummary): RoomBase {
  return {
    ...summary,
    subtitle: 'HCMUTE • HK1 (2026-2027)',
    description: `Không gian trao đổi của ${summary.name}.`,
    channelGroups: [{ id: 'g', name: 'Thông tin chung', channels: [ch(`${summary.id}-general`, 'general')] }],
    memberCount: 1,
    memberPreview: [],
    highlights: [],
  };
}

const MY_ROOMS: RoomSummary[] = [
  { id: 'expense-tracker', kind: 'SPACE', name: 'Expense Tracker', badge: { text: 'Project', tone: 'green' } },
  { id: 'on-thi-csdl', kind: 'SPACE', name: 'Ôn thi CSDL DB01', badge: { text: 'Study', tone: 'neutral' } },
];

const today = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date.toISOString();
};

type Person = { id: string; fullName: string; avatarUrl: string | null };

function seed(id: string, channelId: string, author: Person, role: GroupRole | null, time: string, content: string): Message {
  const createdAt = today(time);
  return {
    id, channelId, clientId: null, author: { ...author, universityName: 'ĐH Sư phạm Kỹ thuật TP.HCM' }, authorRole: role,
    content, attachments: [], replyTo: null, isEdited: false, isDeleted: false, pinnedAt: null, createdAt, updatedAt: createdAt,
  };
}

const MESSAGES: Message[] = [
  seed('m-1', 'et-chung', LE_NAM, 'OWNER', '10:15',
    'Chào Tuấn và Mai nhé! Tối nay **20h** team mình họp online trên Google Meet để chốt DB schema và phân chia task sprint 1.'),
  seed('m-2', 'et-chung', TUAN, 'MEMBER', '10:17',
    'Dạ vâng anh Nam! Em đã dựng sẵn base API và kết nối PostgreSQL. Em cấu hình JWT theo format này nhé:\n```\n{\n  "JwtSettings": { "Issuer": "UniSpace-AuthServer", "ExpiryMinutes": 120 }\n}\n```'),
  seed('m-3', 'et-chung', MAI, 'MEMBER', '10:20',
    'Em vừa cập nhật Figma prototype cho Dashboard, mọi người review thử: https://figma.com/@mai.design/expense-tracker'),
  seed('m-4', 'db-general', THAY_A, 'OWNER', '09:15',
    'Chào các bạn lớp IT204! Lưu ý ôn thi: mọi quan hệ đạt **BCNF** đều đạt **3NF**, nhưng chiều ngược lại *không nhất thiết* đúng.'),
  seed('m-5', 'db-general', KHOA, 'MODERATOR', '09:42',
    'Mẫu tối ưu cho bài lab số 4, tránh `SUBQUERY` lồng trong `WHERE`:\n```\nSELECT s.student_id, ROUND(AVG(e.grade), 2) AS gpa\nFROM students s JOIN enrollments e ON s.student_id = e.student_id\nGROUP BY s.student_id\nHAVING AVG(e.grade) > 8.0;\n```'),
  seed('m-6', 'db-general', { id: 'u-mai-2', fullName: 'Nguyễn Thị Mai', avatarUrl: avatarMai2 }, 'MEMBER', '10:05',
    'Thầy ơi cho em hỏi thêm về cách tìm Minimal Cover khi tập F có phụ thuộc hàm dư thừa ạ?'),
];

const listeners = new Map<string, Set<(event: ChatEvent) => void>>();
const emit = (channelId: string, event: ChatEvent) => listeners.get(channelId)?.forEach((fn) => fn(event));

function requireSession() {
  const userId = mockDb.session.getUserId();
  if (!userId) throw new ApiError(401, 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
  return userId;
}

/** Mock tạo Space (space-api.mock): thêm vào danh sách phòng để thanh bên và getRoom thấy. */
export function addMockSpace(summary: RoomSummary) {
  MY_ROOMS.unshift(summary);
}

export async function getMyRooms(signal?: AbortSignal): Promise<RoomSummary[]> {
  await mockDb.delay(200);
  signal?.throwIfAborted();
  requireSession();
  return MY_ROOMS;
}

export async function getRoom(kind: ChatRoom['kind'], roomId: string, signal?: AbortSignal): Promise<ChatRoom> {
  await mockDb.delay(300);
  signal?.throwIfAborted();
  requireSession();
  const viewer = { viewerRole: 'MEMBER' as const, canPost: true };
  const room = ROOMS.find((item) => item.id === roomId && item.kind === kind);
  if (room) return { ...room, ...viewer };
  const community = kind === 'COMMUNITY' ? MOCK_COMMUNITIES.find((item) => item.id === roomId) : undefined;
  const summary: RoomSummary | undefined = community
    ? { id: community.id, kind, name: community.name, badge: { text: community.subjectCode ?? 'Cộng đồng', tone: 'solid' } }
    : MY_ROOMS.find((item) => item.id === roomId && item.kind === kind);
  if (!summary) throw new ApiError(404, kind === 'SPACE' ? 'Không tìm thấy nhóm.' : 'Không tìm thấy cộng đồng.');
  const fallback = simpleRoom(summary);
  if (!community) return { ...fallback, ...viewer };
  const subtitle = [community.university?.shortName, community.subjectCode].filter(Boolean).join(' • ') || 'Cộng đồng sở thích';
  return { ...fallback, ...viewer, subtitle, description: community.description, memberCount: community.memberCount };
}

/** Cùng luật phân trang với BE: trả cũ → mới; before / after theo thứ tự lưu (BR-F09-12, 13). */
export async function getMessages(channelId: string, query: MessageQuery = {}, signal?: AbortSignal): Promise<MessagePage> {
  await mockDb.delay(300);
  signal?.throwIfAborted();
  requireSession();
  const all = MESSAGES.filter((message) => message.channelId === channelId);
  const limit = query.limit ?? MESSAGE_PAGE_SIZE;
  if (query.after) {
    const index = all.findIndex((message) => message.id === query.after);
    const newer = all.slice(index + 1);
    return { items: newer.slice(0, limit), hasMore: newer.length > limit };
  }
  const end = query.before ? all.findIndex((message) => message.id === query.before) : all.length;
  const start = Math.max(0, end - limit);
  return { items: all.slice(start, end), hasMore: start > 0 };
}

function me(userId: string) {
  const profile = mockDb.getProfile(userId);
  return { id: userId, fullName: profile?.fullName ?? 'Bạn', avatarUrl: profile?.avatarUrl ?? null, universityName: null };
}

/** Người khác thấy tin không có clientId (giống BE). */
const forOthers = (message: Message): Message => ({ ...message, clientId: null });

export async function sendMessage(channelId: string, input: SendMessageInput): Promise<Message> {
  await mockDb.delay(150);
  const userId = requireSession();
  const existing = MESSAGES.find((message) => message.author.id === userId && message.clientId === input.clientId);
  if (existing) return existing;
  const content = input.content.trim();
  if (!content && input.attachmentIds.length === 0) {
    throw new ApiError(400, 'Hãy nhập nội dung hoặc đính kèm tệp.', { content: 'Hãy nhập nội dung hoặc đính kèm tệp.' });
  }
  const target = input.replyToId ? MESSAGES.find((message) => message.id === input.replyToId) : null;
  if (input.replyToId && target?.channelId !== channelId) {
    throw new ApiError(400, 'Tin được trả lời không thuộc kênh này.', { replyToId: 'Chỉ trả lời tin trong cùng kênh.' });
  }
  const now = new Date().toISOString();
  const message: Message = {
    id: crypto.randomUUID(),
    channelId,
    clientId: input.clientId,
    author: me(userId),
    authorRole: 'MEMBER',
    content,
    attachments: [],
    replyTo: target
      ? { id: target.id, authorName: target.author.fullName, excerpt: target.isDeleted ? '' : target.content.slice(0, 100), isDeleted: target.isDeleted }
      : null,
    mentions: (input.mentionIds ?? []).flatMap((id) => {
      const person = [LE_NAM, TUAN, MAI, THAY_A, KHOA].find((p) => p.id === id);
      return person ? [{ id: person.id, fullName: person.fullName }] : [];
    }),
    isEdited: false,
    isDeleted: false,
    pinnedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  MESSAGES.push(message);
  simulateReply(channelId);
  return message;
}

function findOwn(messageId: string) {
  const userId = requireSession();
  const message = MESSAGES.find((item) => item.id === messageId && !item.isDeleted);
  if (!message) throw new ApiError(404, 'Không tìm thấy tin nhắn.');
  if (message.author.id !== userId) throw new ApiError(403, 'Bạn chỉ sửa / xóa được tin của mình.');
  return message;
}

export async function updateMessage(messageId: string, content: string): Promise<Message> {
  await mockDb.delay(150);
  const message = findOwn(messageId);
  Object.assign(message, { content: content.trim(), isEdited: true, updatedAt: new Date().toISOString() });
  emit(message.channelId, { type: 'MESSAGE_UPDATED', message: forOthers(message) });
  return { ...message };
}

export async function deleteMessage(messageId: string): Promise<void> {
  await mockDb.delay(150);
  const message = findOwn(messageId);
  Object.assign(message, { content: '', attachments: [], isDeleted: true, pinnedAt: null });
  emit(message.channelId, { type: 'MESSAGE_DELETED', channelId: message.channelId, messageId });
}

export async function getPins(channelId: string, signal?: AbortSignal): Promise<Message[]> {
  await mockDb.delay(150);
  signal?.throwIfAborted();
  requireSession();
  return MESSAGES.filter((message) => message.channelId === channelId && message.pinnedAt && !message.isDeleted)
    .sort((a, b) => a.pinnedAt!.localeCompare(b.pinnedAt!))
    .map(forOthers);
}

/** Mock không biết vai trò từng người: giao diện chỉ hiện nút ghim cho Owner / Moderator. */
export async function setMessagePinned(messageId: string, pinned: boolean): Promise<Message> {
  await mockDb.delay(150);
  requireSession();
  const message = MESSAGES.find((item) => item.id === messageId && !item.isDeleted);
  if (!message) throw new ApiError(404, 'Không tìm thấy tin nhắn.');
  if (pinned && !message.pinnedAt) {
    const count = MESSAGES.filter((item) => item.channelId === message.channelId && item.pinnedAt && !item.isDeleted).length;
    if (count >= MAX_PINNED_MESSAGES)
      throw new ApiError(409, `Mỗi kênh chỉ ghim tối đa ${MAX_PINNED_MESSAGES} tin. Bỏ ghim một tin trước.`);
    message.pinnedAt = new Date().toISOString();
  }
  if (!pinned) message.pinnedAt = null;
  emit(message.channelId, { type: 'MESSAGE_UPDATED', message: forOthers(message) });
  return { ...message };
}

/** Giả lập một thành viên khác trả lời, để thấy luồng realtime hoạt động. */
function simulateReply(channelId: string) {
  if (import.meta.env.MODE === 'test') return; // test không chờ tin trả lời giả
  const replier = channelId.startsWith('db-') ? KHOA : LE_NAM;
  setTimeout(() => {
    const now = new Date().toISOString();
    const reply: Message = {
      id: crypto.randomUUID(), channelId, clientId: null, author: { ...replier, universityName: null }, authorRole: 'OWNER',
      content: 'Đã nhận nhé 👍', attachments: [], replyTo: null, isEdited: false, isDeleted: false, pinnedAt: null, createdAt: now, updatedAt: now,
    };
    MESSAGES.push(reply);
    emit(channelId, { type: 'MESSAGE_CREATED', message: reply });
  }, 2200);
}

export function subscribe(
  channelId: string,
  onEvent: (event: ChatEvent) => void,
  onStatus: (status: ConnectionStatus) => void = () => {},
): () => void {
  const set = listeners.get(channelId) ?? new Set();
  set.add(onEvent);
  listeners.set(channelId, set);
  queueMicrotask(() => onStatus('connected'));
  return () => set.delete(onEvent);
}

// ---- Thành viên trực tuyến, cài đặt thông báo (mock) ----

const MOCK_ONLINE = new Set([LE_NAM.id, TUAN.id]);

/** Mock: thành viên mẫu cố định cho mọi kênh, Lê Nam và Tuấn đang trực tuyến. */
export async function getChannelMembers(_channelId: string, signal?: AbortSignal): Promise<ChannelMembers> {
  await mockDb.delay(150);
  signal?.throwIfAborted();
  const userId = requireSession();
  const all: ChannelMember[] = [
    { ...LE_NAM, role: 'OWNER' },
    { ...TUAN, role: 'MODERATOR' },
    { ...me(userId), role: 'MEMBER' },
    { ...MAI, role: 'MEMBER' },
    { ...KHOA, role: 'MEMBER' },
  ].map(({ id, fullName, avatarUrl, role }) => ({ id, fullName, avatarUrl, role: role as GroupRole }));
  const online = all.filter((m) => MOCK_ONLINE.has(m.id) || m.id === userId);
  const offline = all.filter((m) => !online.includes(m));
  return { onlineCount: online.length, offlineCount: offline.length, online, offline };
}

const SETTINGS = new Map<string, NotificationSetting>();

/** F13: mốc đọc theo kênh, trong bộ nhớ: channelId → userId → messageId. */
const READS = new Map<string, Map<string, string>>();

export async function getChannelReads(channelId: string, signal?: AbortSignal): Promise<ChannelReader[]> {
  await mockDb.delay(150);
  signal?.throwIfAborted();
  requireSession();
  return [...(READS.get(channelId) ?? [])].map(([userId, messageId]) => {
    const { fullName, avatarUrl } = me(userId);
    return { userId, fullName, avatarUrl, messageId };
  });
}

export async function markChannelRead(channelId: string, messageId: string): Promise<void> {
  await mockDb.delay(150);
  const userId = requireSession();
  const position = (id: string | undefined) => MESSAGES.findIndex((message) => message.channelId === channelId && message.id === id);
  if (position(messageId) < 0) throw new ApiError(400, 'Tin nhắn không thuộc kênh này.', { messageId: 'Không hợp lệ.' });
  const reads = READS.get(channelId) ?? new Map<string, string>();
  READS.set(channelId, reads);
  if (position(reads.get(userId)) >= position(messageId)) return;
  reads.set(userId, messageId);
  emit(channelId, { type: 'CHANNEL_READ', channelId, userId, messageId });
}

/** Mock chỉ có một người dùng: không có ai khác để nhận "đang gõ". */
export function sendTyping(_channelId: string, _typing: boolean) {}

export async function listNotificationSettings(signal?: AbortSignal): Promise<NotificationSetting[]> {
  await mockDb.delay(100);
  signal?.throwIfAborted();
  requireSession();
  return [...SETTINGS.values()];
}

export async function updateNotificationSetting(
  kind: GroupKind,
  groupId: string,
  input: { level?: NotifyLevel; muteFor?: MuteFor },
): Promise<NotificationSetting> {
  await mockDb.delay(150);
  requireSession();
  const key = `${kind}:${groupId}`;
  const current = SETTINGS.get(key);
  let mutedUntil = current?.mutedUntil ?? null;
  if (input.muteFor === null) mutedUntil = null;
  else if (input.muteFor === 'forever') mutedUntil = '9999-12-31T00:00:00.000Z';
  else if (typeof input.muteFor === 'number') mutedUntil = new Date(Date.now() + input.muteFor * 60_000).toISOString();
  const next: NotificationSetting = { kind, groupId, level: input.level ?? current?.level ?? DEFAULT_NOTIFY_LEVEL[kind], mutedUntil };
  SETTINGS.set(key, next);
  return next;
}
