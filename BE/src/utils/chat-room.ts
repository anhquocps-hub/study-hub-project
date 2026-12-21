interface ChatRoomInput {
  id: string;
  kind: 'SPACE' | 'COMMUNITY';
  name: string;
  badge: { text: string; tone: 'accent' | 'solid' };
  subtitle: string;
  description: string;
  channels: { id: string; name: string }[];
  memberCount: number;
  members: { user: { id: string; fullName: string; profile: { avatarUrl: string | null } | null } }[];
  /** F09: vai trò người xem (null = chưa tham gia) và có gửi tin được không (BR-F09-02). */
  viewerRole: 'OWNER' | 'MODERATOR' | 'MEMBER' | null;
  canPost: boolean;
}

/** Đúng shape chatRoomSchema của FE. Tin ghim và tin chưa đọc thuộc Chat API nên tạm để trống. */
export function toChatRoom({ channels, members, ...room }: ChatRoomInput) {
  return {
    ...room,
    channelGroups: [
      {
        id: 'text',
        name: 'Kênh chat',
        channels: channels.map((c) => ({
          id: c.id, name: c.name, icon: null, emoji: null, badge: null, hasUnread: false,
        })),
      },
    ],
    memberPreview: members.map(({ user }) => ({
      id: user.id, fullName: user.fullName, avatarUrl: user.profile?.avatarUrl ?? null,
    })),
    pinnedCount: 0,
    pinned: null,
    highlights: [],
  };
}

/** Những gì toChatRoom cần đọc từ database; giống nhau cho Space và cộng đồng. */
export const ROOM_INCLUDE = {
  channels: { orderBy: [{ position: 'asc' as const }, { createdAt: 'asc' as const }] },
  members: {
    where: { status: 'ACTIVE' as const },
    orderBy: { joinedAt: 'asc' as const },
    take: 3,
    select: { user: { select: { id: true, fullName: true, profile: { select: { avatarUrl: true } } } } },
  },
  _count: { select: { members: { where: { status: 'ACTIVE' as const } } } },
};